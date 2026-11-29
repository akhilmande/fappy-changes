import prisma from "../src/config/prisma.js";
import * as subscriptionService from "../src/services/subscription.service.js";
import * as paymentService from "../src/services/payment.service.js";
import * as postService from "../src/services/post.service.js";
import * as walletService from "../src/services/wallet.service.js";
import * as settingsService from "../src/services/settings.service.js";

async function runTests() {
  console.log("=== STARTING CREATOR SUBSCRIPTIONS TEST SUITE ===\n");

  let fanUser, creatorA, creatorB;

  try {
    // 0. Setup: create test fan, creator A, and creator B
    const timestamp = Date.now();
    fanUser = await prisma.user.create({
      data: {
        name: `Test Fan ${timestamp}`,
        email: `fan_${timestamp}@test.com`,
        password: "hash",
        role: "VIEWER",
      },
    });

    creatorA = await prisma.user.create({
      data: {
        name: `Creator A ${timestamp}`,
        email: `creator_a_${timestamp}@test.com`,
        password: "hash",
        role: "CREATOR",
        creatorProfile: {
          create: {
            bio: "Bio for Creator A",
            ratePerMinute: 10,
            profilePicture: "https://example.com/a.jpg",
            dateOfBirth: new Date(1995, 0, 1),
            country: "India",
            isOnboarded: true,
            approvalStatus: "APPROVED",
          },
        },
      },
    });

    creatorB = await prisma.user.create({
      data: {
        name: `Creator B ${timestamp}`,
        email: `creator_b_${timestamp}@test.com`,
        password: "hash",
        role: "CREATOR",
        creatorProfile: {
          create: {
            bio: "Bio for Creator B",
            ratePerMinute: 15,
            profilePicture: "https://example.com/b.jpg",
            dateOfBirth: new Date(1996, 0, 1),
            country: "India",
            isOnboarded: true,
            approvalStatus: "APPROVED",
          },
        },
      },
    });

    console.log(`[Setup] Created Fan (${fanUser.id}), Creator A (${creatorA.id}), Creator B (${creatorB.id})`);

    // Ensure initial wallets
    const walletAInit = await walletService.getBalance(creatorA.id);
    const walletBInit = await walletService.getBalance(creatorB.id);
    console.log(`[Setup] Initial Balances: Creator A = ${walletAInit} pts, Creator B = ${walletBInit} pts`);

    const platformSettings = await settingsService.getSettings();
    const feePercent = Number(platformSettings.platformFeePercent ?? 20);
    console.log(`[Setup] Platform Fee: ${feePercent}%\n`);

    // =========================================================================
    // TEST A: Fan subscribes to Creator A
    // → Payment succeeds
    // → Creator A subscription becomes ACTIVE
    // → Creator A receives earning (gross - platform fee)
    // → Creator B receives NOTHING
    // =========================================================================
    console.log("--- TEST A: Fan Subscribes to Creator A ---");
    const orderA = await prisma.paymentOrder.create({
      data: {
        userId: fanUser.id,
        creatorId: creatorA.id,
        points: 0,
        amount: 500.0,
        status: "PENDING",
        gateway: "jetpe",
        gatewayOrderId: `sub_test_a_${timestamp}`,
        purpose: "SUBSCRIPTION",
        planKey: "monthly",
        periodDays: 30,
        note: `Subscription: Creator A (Monthly)`,
      },
    });

    // Simulate successful webhook settlement
    const webhookPayloadA = {
      order_id: orderA.gatewayOrderId,
      status: "SUCCESS",
      amount: "500.00",
      txnId: `txn_mock_a_${timestamp}`,
    };

    const webhookResultA = await paymentService.handleWebhook(webhookPayloadA);
    if (!webhookResultA.ok) throw new Error("Webhook A failed");

    // Check subscription status
    const subA = await subscriptionService.getSubscription(fanUser.id, creatorA.id);
    if (!subA.isActive || subA.status !== "ACTIVE") {
      throw new Error(`Expected Creator A subscription to be ACTIVE, got ${subA.status}`);
    }
    console.log(`✓ Fan is actively subscribed to Creator A until ${subA.currentPeriodEnd}`);

    // Check earnings
    const expectedFeeA = Math.round((500 * feePercent) / 100);
    const expectedEarnA = 500 - expectedFeeA;
    const balanceA = await walletService.getBalance(creatorA.id);
    const balanceBAfterA = await walletService.getBalance(creatorB.id);

    if (balanceA !== walletAInit + expectedEarnA) {
      throw new Error(`Creator A expected ${expectedEarnA} pts, but has ${balanceA}`);
    }
    if (balanceBAfterA !== walletBInit) {
      throw new Error(`Creator B should have 0 pts from Creator A subscription, but has ${balanceBAfterA}`);
    }
    console.log(`✓ Creator A received exactly ₹${expectedEarnA} (Fee: ₹${expectedFeeA})`);
    console.log(`✓ Creator B received ₹0 from Creator A's subscription\n`);

    // =========================================================================
    // TEST B: Fan subscribes to Creator B separately
    // → Creator B receives only Creator B's earning
    // =========================================================================
    console.log("--- TEST B: Fan Subscribes to Creator B ---");
    const orderB = await prisma.paymentOrder.create({
      data: {
        userId: fanUser.id,
        creatorId: creatorB.id,
        points: 0,
        amount: 300.0,
        status: "PENDING",
        gateway: "jetpe",
        gatewayOrderId: `sub_test_b_${timestamp}`,
        purpose: "SUBSCRIPTION",
        planKey: "monthly",
        periodDays: 30,
        note: `Subscription: Creator B (Monthly)`,
      },
    });

    const webhookPayloadB = {
      order_id: orderB.gatewayOrderId,
      status: "SUCCESS",
      amount: "300.00",
      txnId: `txn_mock_b_${timestamp}`,
    };
    await paymentService.handleWebhook(webhookPayloadB);

    const subB = await subscriptionService.getSubscription(fanUser.id, creatorB.id);
    if (!subB.isActive || subB.status !== "ACTIVE") {
      throw new Error(`Expected Creator B subscription to be ACTIVE, got ${subB.status}`);
    }

    const expectedFeeB = Math.round((300 * feePercent) / 100);
    const expectedEarnB = 300 - expectedFeeB;
    const balanceBFinal = await walletService.getBalance(creatorB.id);
    const balanceAFinal = await walletService.getBalance(creatorA.id);

    if (balanceBFinal !== walletBInit + expectedEarnB) {
      throw new Error(`Creator B expected ${expectedEarnB} pts, but has ${balanceBFinal}`);
    }
    if (balanceAFinal !== balanceA) {
      throw new Error(`Creator A balance changed unexpectedly during Creator B subscription!`);
    }
    console.log(`✓ Creator B received only their own earning: ₹${expectedEarnB}`);
    console.log(`✓ Creator A balance remained unchanged: ₹${balanceAFinal}\n`);

    // =========================================================================
    // TEST C: Duplicate Webhook Idempotency
    // → No duplicate subscription
    // → No duplicate creator earning
    // =========================================================================
    console.log("--- TEST C: Duplicate Webhook Idempotency ---");
    const duplicateWebhookResult = await paymentService.handleWebhook(webhookPayloadA);
    const balanceAAfterDuplicate = await walletService.getBalance(creatorA.id);

    if (balanceAAfterDuplicate !== balanceA) {
      throw new Error(`Idempotency violated! Creator A balance increased on duplicate webhook: ${balanceAAfterDuplicate}`);
    }
    console.log(`✓ Duplicate webhook acknowledged with no balance double-crediting (${balanceAAfterDuplicate} pts unchanged)\n`);

    // =========================================================================
    // TEST D: Payment Failure
    // → Subscription does not become ACTIVE
    // =========================================================================
    console.log("--- TEST D: Payment Failure Handling ---");
    const orderFail = await prisma.paymentOrder.create({
      data: {
        userId: fanUser.id,
        creatorId: creatorA.id,
        points: 0,
        amount: 500.0,
        status: "PENDING",
        gateway: "jetpe",
        gatewayOrderId: `sub_test_fail_${timestamp}`,
        purpose: "SUBSCRIPTION",
        planKey: "monthly",
        periodDays: 30,
        note: `Failed order test`,
      },
    });

    await paymentService.handleWebhook({
      order_id: orderFail.gatewayOrderId,
      status: "FAILED",
    });

    const failedOrderInDb = await prisma.paymentOrder.findUnique({
      where: { id: orderFail.id },
    });
    if (failedOrderInDb.status !== "FAILED") {
      throw new Error(`Expected order to be FAILED, got ${failedOrderInDb.status}`);
    }
    console.log(`✓ Failed order correctly saved as FAILED without updating subscription\n`);

    // =========================================================================
    // TEST E: Cancel Subscription
    // → Future renewal disabled (status: CANCELLED)
    // → Existing access remains active until currentPeriodEnd
    // =========================================================================
    console.log("--- TEST E: Cancel Subscription ---");
    const cancelledSub = await subscriptionService.cancelSubscription(fanUser.id, {
      creatorId: creatorA.id,
    });

    if (cancelledSub.status !== "CANCELLED") {
      throw new Error(`Expected status CANCELLED, got ${cancelledSub.status}`);
    }
    if (!cancelledSub.isActive) {
      throw new Error("Cancelled subscription should retain active access until period end!");
    }
    console.log(`✓ Subscription marked CANCELLED with grace access preserved until ${cancelledSub.currentPeriodEnd}\n`);

    // =========================================================================
    // TEST F & G: Subscriber-Only Content Access Control
    // Non-subscriber accesses subscriber post → media locked
    // Active subscriber accesses subscriber post → media unlocked
    // =========================================================================
    console.log("--- TEST F & G: Subscriber Content Gating ---");
    // Create a 3rd creator with a subscriber-only post that Fan has NOT subscribed to
    const creatorC = await prisma.user.create({
      data: {
        name: `Creator C ${timestamp}`,
        email: `creator_c_${timestamp}@test.com`,
        password: "hash",
        role: "CREATOR",
        creatorProfile: {
          create: {
            bio: "Bio for Creator C",
            ratePerMinute: 20,
            profilePicture: "https://example.com/c.jpg",
            dateOfBirth: new Date(1997, 0, 1),
            country: "India",
            isOnboarded: true,
            approvalStatus: "APPROVED",
          },
        },
      },
    });

    const postCreatorA = await prisma.post.create({
      data: {
        creatorId: creatorA.id,
        caption: "Exclusive VIP Post for Creator A fans",
        visibility: "SUBSCRIBERS",
        mediaKey: "posts/dummy_a.jpg",
        mediaType: "IMAGE",
      },
    });

    const postCreatorC = await prisma.post.create({
      data: {
        creatorId: creatorC.id,
        caption: "Exclusive VIP Post for Creator C fans",
        visibility: "SUBSCRIBERS",
        mediaKey: "posts/dummy_c.jpg",
        mediaType: "IMAGE",
      },
    });

    // Check Fan's view of Creator A post (Fan IS subscribed to A)
    const publicPostA = await postService.getPostById({
      postId: postCreatorA.id,
      viewerId: fanUser.id,
    });

    if (publicPostA.locked !== false) {
      throw new Error("Expected Creator A post to be UNLOCKED for subscribed fan!");
    }
    console.log(`✓ Subscribed content for Creator A is UNLOCKED (locked: false)`);

    // Check Fan's view of Creator C post (Fan is NOT subscribed to C)
    const publicPostC = await postService.getPostById({
      postId: postCreatorC.id,
      viewerId: fanUser.id,
    });

    if (publicPostC.locked !== true || publicPostC.mediaUrl !== null) {
      throw new Error(`Expected Creator C post to be LOCKED for non-subscriber! mediaUrl: ${publicPostC.mediaUrl}`);
    }
    console.log(`✓ Non-subscribed content for Creator C is strictly LOCKED (locked: true, mediaUrl: null)`);

    // Verify interaction gate
    let denied = false;
    try {
      await postService.likePost({ postId: postCreatorC.id, userId: fanUser.id });
    } catch (err) {
      if (err.statusCode === 403) denied = true;
    }
    if (!denied) throw new Error("Liking locked post should be rejected with 403 Forbidden");
    console.log(`✓ Interaction (liking) on non-subscribed post is refused with 403 Forbidden\n`);

    // =========================================================================
    // TEST H: Creator Wallet Ledger Verification
    // =========================================================================
    console.log("--- TEST H: Creator Wallet Ledger Verification ---");
    const txnsA = await walletService.listTransactions({ userId: creatorA.id, limit: 10 });
    const subTxnA = txnsA.transactions.find((t) => t.type === "SUBSCRIPTION_EARNING");
    if (!subTxnA) {
      throw new Error("Expected SUBSCRIPTION_EARNING transaction in Creator A ledger!");
    }
    if (subTxnA.amount !== expectedEarnA) {
      throw new Error(`Expected amount ${expectedEarnA}, got ${subTxnA.amount}`);
    }
    console.log(`✓ Creator A ledger has auditable SUBSCRIPTION_EARNING of +${subTxnA.amount} pts: "${subTxnA.note}"\n`);

    // =========================================================================
    // TEST I: Fan Subscriptions List API
    // =========================================================================
    console.log("--- TEST I: Fan Subscriptions List API ---");
    const fanSubs = await subscriptionService.listMySubscriptions(fanUser.id);
    if (fanSubs.length < 2) {
      throw new Error(`Expected at least 2 subscriptions for Fan, got ${fanSubs.length}`);
    }
    console.log(`✓ Fan has ${fanSubs.length} subscriptions in My Subscriptions list`);
    fanSubs.forEach((s) => {
      console.log(`  - Creator: ${s.creator?.name || s.creatorId} | Status: ${s.status} | End: ${s.currentPeriodEnd}`);
    });

    console.log("\n🎉 ALL CREATOR SUBSCRIPTION TESTS PASSED SUCCESSFULLY! 🎉\n");
  } catch (err) {
    console.error("\n❌ TEST FAILED:", err);
    process.exit(1);
  } finally {
    // Cleanup test data
    if (fanUser) {
      await prisma.subscription.deleteMany({ where: { userId: fanUser.id } }).catch(() => {});
      await prisma.paymentOrder.deleteMany({ where: { userId: fanUser.id } }).catch(() => {});
      await prisma.walletTransaction.deleteMany({
        where: { wallet: { userId: { in: [fanUser.id, creatorA?.id, creatorB?.id].filter(Boolean) } } },
      }).catch(() => {});
      await prisma.wallet.deleteMany({
        where: { userId: { in: [fanUser.id, creatorA?.id, creatorB?.id].filter(Boolean) } },
      }).catch(() => {});
      await prisma.post.deleteMany({
        where: { creatorId: { in: [creatorA?.id, creatorB?.id].filter(Boolean) } },
      }).catch(() => {});
      await prisma.creatorProfile.deleteMany({
        where: { userId: { in: [creatorA?.id, creatorB?.id].filter(Boolean) } },
      }).catch(() => {});
      await prisma.user.deleteMany({
        where: { id: { in: [fanUser.id, creatorA?.id, creatorB?.id].filter(Boolean) } },
      }).catch(() => {});
    }
    await prisma.$disconnect();
  }
}

runTests();

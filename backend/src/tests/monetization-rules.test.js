import "dotenv/config";
import prisma from "../config/prisma.js";
import * as callsService from "../services/calls.service.js";
import * as postService from "../services/post.service.js";
import * as subscriptionService from "../services/subscription.service.js";
import * as walletService from "../services/wallet.service.js";
import ApiError from "../utils/apiError.js";

async function runMonetizationTests() {
  console.log("=== STARTING MONETIZATION & ACCESS RULES VALIDATION ===\n");

  const timestamp = Date.now();
  const fanPhone = `+1999${String(timestamp).slice(-7)}`;
  const creatorAPhone = `+1888${String(timestamp).slice(-7)}`;
  const creatorBPhone = `+1777${String(timestamp).slice(-7)}`;

  // 1. Create Test Users
  const fan = await prisma.user.create({
    data: {
      email: `fan_${timestamp}@example.com`,
      name: "Test Fan",
      password: "TestPassword123!",
      role: "VIEWER",
      wallet: { create: { balance: 0 } },
    },
    include: { wallet: true },
  });

  const creatorA = await prisma.user.create({
    data: {
      email: `creator_a_${timestamp}@example.com`,
      name: "Creator Alpha",
      password: "TestPassword123!",
      role: "CREATOR",
      creatorProfile: {
        create: {
          bio: "Creator Alpha Bio",
          ratePerMinute: 10.0, // 10 pts/min video
          audioRatePerMinute: 5.0, // 5 pts/min audio
          profilePicture: "https://example.com/alpha.jpg",
          dateOfBirth: new Date("1995-01-01"),
          country: "US",
          isOnboarded: true,
        },
      },
    },
    include: { creatorProfile: true },
  });

  const creatorB = await prisma.user.create({
    data: {
      email: `creator_b_${timestamp}@example.com`,
      name: "Creator Beta",
      password: "TestPassword123!",
      role: "CREATOR",
      creatorProfile: {
        create: {
          bio: "Creator Beta Bio",
          ratePerMinute: 15.0,
          audioRatePerMinute: 8.0,
          profilePicture: "https://example.com/beta.jpg",
          dateOfBirth: new Date("1996-01-01"),
          country: "US",
          isOnboarded: true,
        },
      },
    },
    include: { creatorProfile: true },
  });

  // Create private posts for Creator A and Creator B
  const postAlphaPrivate = await prisma.post.create({
    data: {
      creatorId: creatorA.id,
      caption: "Super Secret VIP Drop from Creator Alpha",
      mediaKey: "uploads/posts/secret-alpha.mp4",
      mediaType: "VIDEO",
      visibility: "SUBSCRIBERS",
      tags: ["exclusive", "alpha"],
    },
  });

  const postBetaPrivate = await prisma.post.create({
    data: {
      creatorId: creatorB.id,
      caption: "Super Secret VIP Drop from Creator Beta",
      mediaKey: "uploads/posts/secret-beta.mp4",
      mediaType: "VIDEO",
      visibility: "SUBSCRIBERS",
      tags: ["exclusive", "beta"],
    },
  });

  try {
    // ==========================================
    // SCENARIO 1: Fan has 100 points and no subscription
    // ==========================================
    console.log("--------------------------------------------------");
    console.log("SCENARIO 1: Fan has 100 points and no subscription");
    console.log("--------------------------------------------------");
    await prisma.wallet.update({
      where: { userId: fan.id },
      data: { balance: 100 },
    });

    // Audio call initiation
    const audioCall = await callsService.initiatePrivateCall({
      callerId: fan.id,
      callType: "AUDIO_CALL",
      calleeUserId: creatorA.id,
    });
    console.log("✓ Audio call available & authorized (Call ID:", audioCall.id, ")");

    // Clean up call
    await prisma.call.update({
      where: { id: audioCall.id },
      data: { status: "ENDED", endedAt: new Date() },
    });

    // Video call initiation
    const videoCall = await callsService.initiatePrivateCall({
      callerId: fan.id,
      callType: "PRIVATE_CALL",
      calleeUserId: creatorA.id,
    });
    console.log("✓ Video call available & authorized (Call ID:", videoCall.id, ")");

    // Clean up call
    await prisma.call.update({
      where: { id: videoCall.id },
      data: { status: "ENDED", endedAt: new Date() },
    });

    // Private posts check
    const postCheck1 = await postService.getPostById(postAlphaPrivate.id, fan.id, "VIEWER");
    if (postCheck1.locked === true && postCheck1.mediaUrl === null && postCheck1.caption === null) {
      console.log("✓ Private posts remain locked and content/media withheld from fan");
    } else {
      throw new Error("Scenario 1 failed: Private post was not properly locked!");
    }

    // ==========================================
    // SCENARIO 2: Fan has 0 points and active subscription
    // ==========================================
    console.log("\n--------------------------------------------------");
    console.log("SCENARIO 2: Fan has 0 points and active subscription");
    console.log("--------------------------------------------------");
    await prisma.wallet.update({
      where: { userId: fan.id },
      data: { balance: 0 },
    });

    // Create active subscription to Creator A
    await prisma.subscription.upsert({
      where: { userId_creatorId: { userId: fan.id, creatorId: creatorA.id } },
      create: {
        userId: fan.id,
        creatorId: creatorA.id,
        status: "ACTIVE",
        planKey: "vip-monthly",
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
      update: {
        status: "ACTIVE",
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    // Check private post unlocked
    const postCheck2 = await postService.getPostById(postAlphaPrivate.id, fan.id, "VIEWER");
    if (postCheck2.locked === false && postCheck2.mediaUrl !== null && postCheck2.caption !== null) {
      console.log("✓ Private posts of Creator A are unlocked with full caption & media");
    } else {
      throw new Error("Scenario 2 failed: Private post should be unlocked with active sub!");
    }

    // Audio call blocked
    let audioBlocked = false;
    try {
      await callsService.initiatePrivateCall({
      callerId: fan.id,
        callType: "AUDIO_CALL",
        calleeUserId: creatorA.id,
      });
    } catch (err) {
      if (err.statusCode === 402) {
        audioBlocked = true;
        console.log("✓ Audio call blocked with 402 INSUFFICIENT_BALANCE:", err.message);
      }
    }
    if (!audioBlocked) throw new Error("Audio call was not blocked with 0 points!");

    // Video call blocked
    let videoBlocked = false;
    try {
      await callsService.initiatePrivateCall({
      callerId: fan.id,
        callType: "PRIVATE_CALL",
        calleeUserId: creatorA.id,
      });
    } catch (err) {
      if (err.statusCode === 402) {
        videoBlocked = true;
        console.log("✓ Video call blocked with 402 INSUFFICIENT_BALANCE:", err.message);
      }
    }
    if (!videoBlocked) throw new Error("Video call was not blocked with 0 points!");

    // ==========================================
    // SCENARIO 3: Fan has points but no subscription
    // ==========================================
    console.log("\n--------------------------------------------------");
    console.log("SCENARIO 3: Fan has points but no subscription");
    console.log("--------------------------------------------------");
    // Remove subscription
    await prisma.subscription.deleteMany({ where: { userId: fan.id } });
    await prisma.wallet.update({
      where: { userId: fan.id },
      data: { balance: 50 },
    });

    const call3Audio = await callsService.initiatePrivateCall({
      callerId: fan.id,
      callType: "AUDIO_CALL",
      calleeUserId: creatorA.id,
    });
    console.log("✓ Audio call available");
    await prisma.call.update({ where: { id: call3Audio.id }, data: { status: "ENDED" } });

    const call3Video = await callsService.initiatePrivateCall({
      callerId: fan.id,
      callType: "PRIVATE_CALL",
      calleeUserId: creatorA.id,
    });
    console.log("✓ Video call available");
    await prisma.call.update({ where: { id: call3Video.id }, data: { status: "ENDED" } });

    const postCheck3 = await postService.getPostById(postAlphaPrivate.id, fan.id, "VIEWER");
    if (postCheck3.locked === true) {
      console.log("✓ Private posts locked without active subscription");
    } else {
      throw new Error("Scenario 3 failed: Posts should be locked without subscription!");
    }

    // ==========================================
    // SCENARIO 4: Fan has active subscription to Creator A
    // ==========================================
    console.log("\n--------------------------------------------------");
    console.log("SCENARIO 4: Fan has active subscription to Creator A");
    console.log("--------------------------------------------------");
    await prisma.subscription.create({
      data: {
        userId: fan.id,
        creatorId: creatorA.id,
        status: "ACTIVE",
        planKey: "vip-monthly",
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    const postAlphaCheck4 = await postService.getPostById(postAlphaPrivate.id, fan.id, "VIEWER");
    const postBetaCheck4 = await postService.getPostById(postBetaPrivate.id, fan.id, "VIEWER");

    if (postAlphaCheck4.locked === false) {
      console.log("✓ Creator A private posts unlocked for subscriber");
    } else {
      throw new Error("Scenario 4 failed: Creator A post should be unlocked!");
    }

    if (postBetaCheck4.locked === true && postBetaCheck4.mediaUrl === null) {
      console.log("✓ Creator B private posts remain strictly locked and withheld");
    } else {
      throw new Error("Scenario 4 failed: Creator B post should remain locked!");
    }

    // ==========================================
    // SCENARIO 5: Fan subscription expires
    // ==========================================
    console.log("\n--------------------------------------------------");
    console.log("SCENARIO 5: Fan subscription expires");
    console.log("--------------------------------------------------");
    await prisma.subscription.updateMany({
      where: { userId: fan.id, creatorId: creatorA.id },
      data: {
        status: "EXPIRED",
        currentPeriodEnd: new Date(Date.now() - 10000),
      },
    });

    const postAlphaCheck5 = await postService.getPostById(postAlphaPrivate.id, fan.id, "VIEWER");
    if (postAlphaCheck5.locked === true && postAlphaCheck5.mediaUrl === null) {
      console.log("✓ Creator A private posts become locked after expiration");
    } else {
      throw new Error("Scenario 5 failed: Expired subscription still unlocks posts!");
    }

    // Calls still work independently because fan has points (50 pts)
    const call5Audio = await callsService.initiatePrivateCall({
      callerId: fan.id,
      callType: "AUDIO_CALL",
      calleeUserId: creatorA.id,
    });
    console.log("✓ Calls/points system remains completely independent after sub expires");
    await prisma.call.update({ where: { id: call5Audio.id }, data: { status: "ENDED" } });

    // ==========================================
    // SCENARIO 6: Fan has enough points for audio but not video
    // ==========================================
    console.log("\n--------------------------------------------------");
    console.log("SCENARIO 6: Fan has enough points for audio but not video");
    console.log("--------------------------------------------------");
    // Creator A rates: audio = 5, video = 10
    // Set fan balance to 7 points (>= 5 audio, < 10 video)
    await prisma.wallet.update({
      where: { userId: fan.id },
      data: { balance: 7 },
    });

    const call6Audio = await callsService.initiatePrivateCall({
      callerId: fan.id,
      callType: "AUDIO_CALL",
      calleeUserId: creatorA.id,
    });
    console.log("✓ Audio call (5 pts/min) succeeded with 7 points balance");
    await prisma.call.update({ where: { id: call6Audio.id }, data: { status: "ENDED" } });

    let videoBlocked6 = false;
    try {
      await callsService.initiatePrivateCall({
      callerId: fan.id,
        callType: "PRIVATE_CALL",
        calleeUserId: creatorA.id,
      });
    } catch (err) {
      if (err.statusCode === 402) {
        videoBlocked6 = true;
        console.log("✓ Video call (10 pts/min) blocked with 402 INSUFFICIENT_BALANCE");
      }
    }
    if (!videoBlocked6) throw new Error("Scenario 6 failed: Video call should have been blocked!");

    // ==========================================
    // SCENARIO 7: Fan tries to bypass frontend restrictions through API
    // ==========================================
    console.log("\n--------------------------------------------------");
    console.log("SCENARIO 7: Fan tries to bypass frontend restrictions through API");
    console.log("--------------------------------------------------");
    // 1) Direct API fetch of private post without subscription
    const bypassPost = await postService.getPostById(postBetaPrivate.id, fan.id, "VIEWER");
    if (bypassPost.locked === true && bypassPost.mediaUrl === null && bypassPost.caption === null) {
      console.log("✓ Backend rejects unauthorized private content access and withholds media & text");
    } else {
      throw new Error("Scenario 7 failed: Backend leaked private content on direct API fetch!");
    }

    // 2) Direct call API request with insufficient balance (set balance to 2)
    await prisma.wallet.update({
      where: { userId: fan.id },
      data: { balance: 2 },
    });
    let bypassCallRejected = false;
    try {
      await callsService.initiatePrivateCall({
      callerId: fan.id,
        callType: "AUDIO_CALL",
        calleeUserId: creatorA.id,
      });
    } catch (err) {
      if (err.statusCode === 402) {
        bypassCallRejected = true;
        console.log("✓ Backend rejects call without sufficient points at API layer");
      }
    }
    if (!bypassCallRejected) throw new Error("Scenario 7 failed: Call without points was not rejected!");

    console.log("\n==================================================");
    console.log("🎉 ALL 7 SCENARIOS PASSED PERFECTLY!");
    console.log("==================================================");
  } finally {
    // Cleanup test data
    await prisma.call.deleteMany({ where: { callerId: fan.id } });
    await prisma.subscription.deleteMany({ where: { userId: fan.id } });
    await prisma.post.deleteMany({ where: { id: { in: [postAlphaPrivate.id, postBetaPrivate.id] } } });
    await prisma.walletTransaction.deleteMany({ where: { wallet: { userId: fan.id } } });
    await prisma.wallet.deleteMany({ where: { userId: fan.id } });
    await prisma.creatorProfile.deleteMany({ where: { userId: { in: [creatorA.id, creatorB.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [fan.id, creatorA.id, creatorB.id] } } });
    await prisma.$disconnect();
  }
}

runMonetizationTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Test failed with error:", err);
    process.exit(1);
  });

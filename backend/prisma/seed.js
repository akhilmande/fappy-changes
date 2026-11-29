// Seeds the admin account. Idempotent — safe to run repeatedly: an existing
// user with ADMIN_EMAIL is promoted/updated, otherwise a fresh admin is
// created. Run with:  npm run seed:admin   (from backend/)
import "dotenv/config";
import bcrypt from "bcryptjs";
import prisma from "../src/config/prisma.js";

// Default must be a real-looking TLD — the login validator (Joi .email())
// rejects fake TLDs like .local, which would make the seeded admin unusable.
const email = (process.env.ADMIN_EMAIL || "admin@creatorhub.com").toLowerCase().trim();
const password = process.env.ADMIN_PASSWORD || "ChangeMe123!";
const name = process.env.ADMIN_NAME || "Platform Admin";

const main = async () => {
  const hashed = await bcrypt.hash(password, 12);

  const admin = await prisma.user.upsert({
    where: { email },
    update: { role: "ADMIN", status: "ACTIVE", password: hashed },
    create: { name, email, password: hashed, role: "ADMIN" },
    select: { id: true, email: true, role: true },
  });

  console.log(`Admin ready: ${admin.email} (${admin.id})`);
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
    console.warn(
      "WARNING: ADMIN_EMAIL/ADMIN_PASSWORD not set — using defaults " +
        "(admin@creatorhub.com / ChangeMe123!). Set them in backend/.env and re-run."

        
    );
  }
};

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

import { AuthRepository, PrismaClient } from '../src/index.js';
import { emailSchema, passwordSchema } from '@scoreprediction/contracts';

const db = new PrismaClient();
try {
  const email = emailSchema.parse(process.env.BOOTSTRAP_EMAIL);
  const password = passwordSchema.parse(process.env.BOOTSTRAP_PASSWORD);
  const displayName = process.env.BOOTSTRAP_DISPLAY_NAME?.trim();
  if (!displayName || displayName.length > 100)
    throw new Error('Invalid display name');
  const admin = await new AuthRepository(db).createAdmin(
    email,
    displayName,
    password,
  );
  console.log(
    JSON.stringify({
      event: 'admin.created',
      id: admin.id,
      email: admin.email,
    }),
  );
} catch {
  console.error(
    'Admin creation failed. Check BOOTSTRAP_EMAIL, BOOTSTRAP_DISPLAY_NAME, BOOTSTRAP_PASSWORD (12–128 characters), and duplicate email.',
  );
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}

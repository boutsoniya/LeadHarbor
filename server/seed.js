require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');

async function seedAdmin() {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
  if (!username || !password) throw new Error('Set ADMIN_USERNAME and ADMIN_PASSWORD before provisioning an admin.');
  if (password.length < 14) throw new Error('ADMIN_PASSWORD must be at least 14 characters.');

  await mongoose.connect(process.env.MONGODB_URI);
  try {
    const existing = await User.findOne({ username });
    if (existing) {
      console.log(`Admin account "${username}" already exists; no changes made.`);
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    await User.create({ username, password: hashedPassword });
    console.log(`Admin account "${username}" created successfully.`);
  } finally {
    await mongoose.disconnect();
  }
}

seedAdmin().catch((error) => {
  console.error('Admin provisioning failed:', error.message);
  process.exitCode = 1;
});

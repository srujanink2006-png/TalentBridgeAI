import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User } from '../src/models/index.js';

async function createFirstAdmin() {
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new Error('ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD must be set.');
  }
  if (name.length < 2 || name.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Provide an admin name between 2 and 80 characters and a valid email address.');
  }
  if (password.length < 12) {
    throw new Error('ADMIN_PASSWORD must be at least 12 characters long.');
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('ADMIN_PASSWORD must be no more than 72 UTF-8 bytes for bcrypt.');
  }
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be set.');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  let provisioningReserved = false;
  try {
    await mongoose.connection.collection('admin_provisioning').insertOne({
      _id: 'first-admin',
      createdAt: new Date()
    });
    provisioningReserved = true;
    if (await User.exists({ role: 'admin' })) {
      throw new Error('An admin account already exists; first-admin setup is disabled.');
    }
    if (await User.exists({ email })) {
      throw new Error('That email address already belongs to an account.');
    }

    await User.create({
      name,
      email,
      password: await bcrypt.hash(password, 12),
      role: 'admin',
      isActive: true
    });
    console.log('The first admin account was created.');
  } catch (error) {
    if (provisioningReserved && !(await User.exists({ role: 'admin' }))) {
      await mongoose.connection.collection('admin_provisioning').deleteOne({ _id: 'first-admin' });
    }
    if (error.code === 11000) {
      throw new Error('First-admin provisioning has already been claimed.');
    }
    throw error;
  } finally {
    await mongoose.disconnect();
  }
}

createFirstAdmin().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

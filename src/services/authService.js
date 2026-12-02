import bcrypt from 'bcrypt';
import { findUserByEmail, findUserById } from '../data/users.js';

export async function authenticateUser(email, password) {
  if (!email || !password) {
    throw new Error('Email and password are required');
  }

  const user = await findUserByEmail(email);
  if (!user) {
    throw new Error('Invalid email or password');
  }

  const passwordMatch = await bcrypt.compare(password, user.password_hash);
  if (!passwordMatch) {
    throw new Error('Invalid email or password');
  }

  return {
    id: user.id,
    email: user.email,
    role: user.role
  };
}

export async function getUserById(id) {
  return await findUserById(id);
}

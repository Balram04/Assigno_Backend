import express from 'express';
import { body } from 'express-validator';
import { register, login, verifyToken, getProfile } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validation.js';

const router = express.Router();

// Register - Enhanced validation
router.post(
  '/register',
  [
    body('email')
      .isEmail()
      .withMessage('Please enter a valid email address')
      .normalizeEmail(),
    body('password')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters')
      .matches(/[a-zA-Z]/)
      .withMessage('Password must contain at least one letter')
      .matches(/[0-9]/)
      .withMessage('Password must contain at least one number'),
    body('fullName')
      .trim()
      .isLength({ min: 2 })
      .withMessage('Full name must be at least 2 characters')
      .notEmpty()
      .withMessage('Full name is required'),
    body('role')
      .optional()
      .isIn(['student', 'professor', 'admin'])
      .withMessage('Role must be student, professor, or admin'),
    body('studentId')
      .if(body('role').equals('student'))
      .trim()
      .notEmpty()
      .withMessage('Student ID is required for student accounts'),
    body('department').optional().trim(),
    body('phoneNumber').optional().trim(),
    validate
  ],
  register
);

// Login - Enhanced validation
router.post(
  '/login',
  [
    body('email')
      .isEmail()
      .withMessage('Please enter a valid email address')
      .normalizeEmail(),
    body('password')
      .notEmpty()
      .withMessage('Password is required'),
    validate
  ],
  login
);

// Get profile (protected)
router.get('/profile', authenticate, getProfile);

// Verify token - returns full user info
router.get('/verify', authenticate, verifyToken);

export default router;

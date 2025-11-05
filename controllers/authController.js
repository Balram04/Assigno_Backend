import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { generateToken } from '../utils/jwt.js';

// Helper function to validate email format
const isValidEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

// Helper function to validate password strength
const isValidPassword = (password) => {
  // At least 6 characters, contains letter and number
  return password.length >= 6 && /[a-zA-Z]/.test(password) && /[0-9]/.test(password);
};

// Login user
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // Validation
    if (!email || !email.trim()) {
      return res.status(400).json({ 
        error: 'Email is required',
        field: 'email'
      });
    }

    if (!password || !password.trim()) {
      return res.status(400).json({ 
        error: 'Password is required',
        field: 'password'
      });
    }
    
    // Find user by email
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(401).json({ 
        error: 'Invalid email or password',
        field: 'email'
      });
    }
    
    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ 
        error: 'Invalid email or password',
        field: 'password'
      });
    }
    
    // Generate JWT token
    const token = generateToken(user._id.toString(), user.role);
    
    // Return user info and token
    res.json({
      success: true,
      message: 'Login successful!',
      user: {
        id: user._id.toString(),
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        studentId: user.studentId,
        department: user.department,
        avatar: user.avatar
      },
      token
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ 
      error: 'Login failed. Please try again later.',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Verify JWT token and return user info
export const verifyToken = async (req, res) => {
  try {
    // User info already attached by authenticate middleware
    const userId = req.user.userId;
    
    // Fetch user from database
    const user = await User.findById(userId).select('-password');
    
    if (!user) {
      return res.status(404).json({ 
        success: false,
        error: 'User not found. Please log in again.' 
      });
    }
    
    res.json({
      success: true,
      user: {
        id: user._id.toString(),
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        studentId: user.studentId,
        department: user.department,
        phoneNumber: user.phoneNumber,
        avatar: user.avatar,
        enrolledCourses: user.enrolledCourses,
        taughtCourses: user.taughtCourses
      }
    });
  } catch (error) {
    console.error('Token verification error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Token verification failed. Please log in again.',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// Register new user
export const register = async (req, res) => {
  try {
    const { email, password, fullName, role, studentId, department, phoneNumber } = req.body;
    
    // Detailed input validation
    if (!email || !email.trim()) {
      return res.status(400).json({ 
        error: 'Email is required',
        field: 'email'
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ 
        error: 'Please enter a valid email address',
        field: 'email'
      });
    }

    if (!password) {
      return res.status(400).json({ 
        error: 'Password is required',
        field: 'password'
      });
    }

    if (!isValidPassword(password)) {
      return res.status(400).json({ 
        error: 'Password must be at least 6 characters and contain both letters and numbers',
        field: 'password'
      });
    }

    if (!fullName || !fullName.trim()) {
      return res.status(400).json({ 
        error: 'Full name is required',
        field: 'fullName'
      });
    }

    if (fullName.trim().length < 2) {
      return res.status(400).json({ 
        error: 'Full name must be at least 2 characters long',
        field: 'fullName'
      });
    }

    // Validate role
    const validRoles = ['student', 'professor', 'admin'];
    const userRole = role || 'student';
    
    if (!validRoles.includes(userRole)) {
      return res.status(400).json({ 
        error: 'Invalid role. Must be student, professor, or admin',
        field: 'role'
      });
    }

    // For students, studentId is required
    if (userRole === 'student' && (!studentId || !studentId.trim())) {
      return res.status(400).json({ 
        error: 'Student ID is required for student accounts',
        field: 'studentId'
      });
    }
    
    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    
    if (existingUser) {
      return res.status(409).json({ 
        error: 'An account with this email already exists',
        field: 'email'
      });
    }

    // Check if studentId is already taken (for students)
    if (userRole === 'student' && studentId) {
      const existingStudentId = await User.findOne({ studentId: studentId.trim() });
      if (existingStudentId) {
        return res.status(409).json({ 
          error: 'This student ID is already registered',
          field: 'studentId'
        });
      }
    }
    
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);
    
    // Create user
    const user = await User.create({
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      fullName: fullName.trim(),
      role: userRole,
      studentId: studentId?.trim() || undefined,
      department: department?.trim() || undefined,
      phoneNumber: phoneNumber?.trim() || undefined
    });
    
    const token = generateToken(user._id.toString(), user.role);
    
    res.status(201).json({
      success: true,
      message: 'Registration successful! Welcome to JoinEazy',
      user: {
        id: user._id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        studentId: user.studentId,
        department: user.department
      },
      token
    });
  } catch (error) {
    console.error('Register error:', error);
    
    // Handle mongoose validation errors
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ 
        error: messages[0] || 'Validation failed'
      });
    }
    
    res.status(500).json({ 
      error: 'Registration failed. Please try again later.'
    });
  }
};

// Get current user profile
export const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select('-password');
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    res.json({
      id: user._id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      studentId: user.studentId,
      createdAt: user.createdAt
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
};

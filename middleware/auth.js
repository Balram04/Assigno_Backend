import { verifyToken } from '../utils/jwt.js';

// Authenticate user middleware
export const authenticate = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ 
        error: 'Authentication required. Please log in to continue.' 
      });
    }
    
    const decoded = verifyToken(token);
    
    if (!decoded) {
      return res.status(401).json({ 
        error: 'Invalid or expired token. Please log in again.' 
      });
    }
    
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ 
      error: 'Authentication failed. Please log in again.' 
    });
  }
};

// Alias for backward compatibility
export const authenticateToken = authenticate;

// Check if user is admin
export const isAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ 
      error: 'Access denied. Admin privileges required.' 
    });
  }
  next();
};

// Check if user is student
export const isStudent = (req, res, next) => {
  if (req.user.role !== 'student') {
    return res.status(403).json({ 
      error: 'Access denied. This action is only available to students.' 
    });
  }
  next();
};

// Check if user is professor
export const isProfessor = (req, res, next) => {
  if (req.user.role !== 'professor') {
    return res.status(403).json({ 
      error: 'Access denied. This action is only available to professors.' 
    });
  }
  next();
};

// Check if user is professor or admin
export const isProfessorOrAdmin = (req, res, next) => {
  if (req.user.role !== 'professor' && req.user.role !== 'admin') {
    return res.status(403).json({ 
      error: 'Access denied. Professor or admin privileges required.' 
    });
  }
  next();
};

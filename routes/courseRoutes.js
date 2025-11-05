import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import {
  createCourse,
  getAllCourses,
  getCourseById,
  updateCourse,
  deleteCourse,
  enrollStudent,
  unenrollStudent,
  getStudentCourses,
  getProfessorCourses,
  getCourseStudents,
  getCourseAssignments,
  getCourseAnalytics
} from '../controllers/courseController.js';

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// Course CRUD operations
router.post('/', createCourse); // Create new course (professor/admin)
router.get('/', getAllCourses); // Get all courses
router.get('/student/:studentId', getStudentCourses); // Get student's enrolled courses
router.get('/professor/:professorId', getProfessorCourses); // Get professor's courses
router.get('/:courseId', getCourseById); // Get single course
router.put('/:courseId', updateCourse); // Update course
router.delete('/:courseId', deleteCourse); // Delete course

// Enrollment operations
router.post('/:courseId/enroll', enrollStudent); // Enroll student in course
router.post('/:courseId/unenroll', unenrollStudent); // Unenroll student

// Course data
router.get('/:courseId/students', getCourseStudents); // Get all students in course
router.get('/:courseId/assignments', getCourseAssignments); // Get all assignments for course
router.get('/:courseId/analytics', getCourseAnalytics); // Get course analytics

export default router;

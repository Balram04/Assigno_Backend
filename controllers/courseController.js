import Course from '../models/Course.js';
import User from '../models/User.js';
import Assignment from '../models/Assignment.js';
import Submission from '../models/Submission.js';

// Create new course
export const createCourse = async (req, res) => {
  try {
    const { courseCode, courseName, description, department, semester, year, credits, maxStudents, scheduleInfo, color } = req.body;
    
    // Verify user is professor or admin
    if (req.user.role !== 'professor' && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only professors can create courses' });
    }

    // Check if course code already exists
    const existingCourse = await Course.findOne({ courseCode });
    if (existingCourse) {
      return res.status(400).json({ error: 'Course code already exists' });
    }

    const course = await Course.create({
      courseCode,
      courseName,
      description,
      department,
      semester,
      year,
      credits,
      maxStudents,
      professor: req.user.userId,
      scheduleInfo,
      color
    });

    // Add course to professor's taught courses
    await User.findByIdAndUpdate(req.user.userId, {
      $addToSet: { taughtCourses: course._id }
    });

    await course.populate('professor', 'fullName email');

    res.status(201).json({
      message: 'Course created successfully',
      course
    });
  } catch (error) {
    console.error('Create course error:', error);
    res.status(500).json({ error: 'Failed to create course' });
  }
};

// Get all courses
export const getAllCourses = async (req, res) => {
  try {
    const { status, semester, year } = req.query;
    const query = {};

    if (status) query.status = status;
    if (semester) query.semester = semester;
    if (year) query.year = parseInt(year);

    const courses = await Course.find(query)
      .populate('professor', 'fullName email')
      .sort({ createdAt: -1 });

    res.json({ courses });
  } catch (error) {
    console.error('Get courses error:', error);
    res.status(500).json({ error: 'Failed to fetch courses' });
  }
};

// Get course by ID
export const getCourseById = async (req, res) => {
  try {
    const { courseId } = req.params;

    const course = await Course.findById(courseId)
      .populate('professor', 'fullName email avatar department')
      .populate('enrolledStudents.studentId', 'fullName email studentId avatar');

    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Check if student is enrolled (for students only)
    let isEnrolled = true;
    if (req.user.role === 'student') {
      isEnrolled = course.enrolledStudents.some(
        enrollment => 
          enrollment.studentId._id.toString() === req.user.userId && 
          enrollment.status === 'active'
      );
    }

    // Get assignments for this course (only if student is enrolled or user is professor/admin)
    let assignmentsWithSubmissions = [];
    if (isEnrolled || req.user.role === 'professor' || req.user.role === 'admin') {
      const assignments = await Assignment.find({ courseId, status: 'published' })
        .populate('createdBy', 'fullName email')
        .sort({ dueDate: 1 }); // Sort by due date ascending (nearest first)

      // If user is a student, get their submission status for each assignment
      if (req.user.role === 'student') {
        assignmentsWithSubmissions = await Promise.all(
          assignments.map(async (assignment) => {
            const submission = await Submission.findOne({
              assignmentId: assignment._id,
              studentId: req.user.userId
            });
            
            const assignmentObj = assignment.toObject();
            return {
              ...assignmentObj,
              userSubmission: submission ? {
                id: submission._id,
                status: submission.status,
                submittedAt: submission.submittedAt,
                grade: submission.grade,
                feedback: submission.feedback
              } : null
            };
          })
        );
      } else {
        assignmentsWithSubmissions = assignments;
      }
    }

    res.json({ 
      course,
      assignments: assignmentsWithSubmissions,
      isEnrolled: req.user.role === 'student' ? isEnrolled : true
    });
  } catch (error) {
    console.error('Get course error:', error);
    res.status(500).json({ error: 'Failed to fetch course' });
  }
};

// Update course
export const updateCourse = async (req, res) => {
  try {
    const { courseId } = req.params;
    const updates = req.body;

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Check if user is the professor of the course or admin
    if (course.professor.toString() !== req.user.userId && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to update this course' });
    }

    const updatedCourse = await Course.findByIdAndUpdate(
      courseId,
      { $set: updates },
      { new: true, runValidators: true }
    ).populate('professor', 'fullName email');

    res.json({
      message: 'Course updated successfully',
      course: updatedCourse
    });
  } catch (error) {
    console.error('Update course error:', error);
    res.status(500).json({ error: 'Failed to update course' });
  }
};

// Delete course
export const deleteCourse = async (req, res) => {
  try {
    const { courseId } = req.params;

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Check if user is the professor of the course or admin
    if (course.professor.toString() !== req.user.userId && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to delete this course' });
    }

    await Course.findByIdAndDelete(courseId);

    res.json({ message: 'Course deleted successfully' });
  } catch (error) {
    console.error('Delete course error:', error);
    res.status(500).json({ error: 'Failed to delete course' });
  }
};

// Enroll student in course
export const enrollStudent = async (req, res) => {
  try {
    const { courseId } = req.params;
    // Use studentId from request body if provided (for admin/professor enrollment)
    // Otherwise use the authenticated user's ID (for self-enrollment)
    const studentId = req.body.studentId || req.user.userId;

    // Verify the user is a student if self-enrolling
    if (!req.body.studentId && req.user.role !== 'student') {
      return res.status(403).json({ error: 'Only students can enroll in courses' });
    }

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Check if course is full (only count active enrollments)
    const activeEnrollmentCount = course.enrolledStudents.filter(s => s.status === 'active').length;
    if (activeEnrollmentCount >= course.maxStudents) {
      return res.status(400).json({ error: 'Course is full' });
    }

    // Check if student is already enrolled with active status
    const isEnrolled = course.enrolledStudents.some(
      s => s.studentId && s.studentId.toString() === studentId && s.status === 'active'
    );

    if (isEnrolled) {
      return res.status(400).json({ error: 'Student already enrolled in this course' });
    }

    // Check if student was previously enrolled but dropped - reactivate if so
    const previousEnrollment = course.enrolledStudents.find(
      s => s.studentId && s.studentId.toString() === studentId
    );

    if (previousEnrollment) {
      // Reactivate previous enrollment
      previousEnrollment.status = 'active';
      previousEnrollment.enrolledAt = new Date();
    } else {
      // Add new student to course
      course.enrolledStudents.push({
        studentId,
        status: 'active'
      });
    }

    await course.save();

    // Add course to student's enrolled courses (using $addToSet prevents duplicates)
    await User.findByIdAndUpdate(studentId, {
      $addToSet: { enrolledCourses: courseId }
    });

    await course.populate('enrolledStudents.studentId', 'fullName email studentId');

    res.json({
      message: 'Student enrolled successfully',
      course
    });
  } catch (error) {
    console.error('Enroll student error:', error);
    res.status(500).json({ error: 'Failed to enroll student' });
  }
};

// Unenroll student from course
export const unenrollStudent = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { studentId } = req.body;

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Update student status to dropped
    const studentIndex = course.enrolledStudents.findIndex(
      s => s.studentId.toString() === studentId
    );

    if (studentIndex === -1) {
      return res.status(404).json({ error: 'Student not found in course' });
    }

    course.enrolledStudents[studentIndex].status = 'dropped';
    await course.save();

    // Remove course from student's enrolled courses
    await User.findByIdAndUpdate(studentId, {
      $pull: { enrolledCourses: courseId }
    });

    res.json({ message: 'Student unenrolled successfully' });
  } catch (error) {
    console.error('Unenroll student error:', error);
    res.status(500).json({ error: 'Failed to unenroll student' });
  }
};

// Get student's enrolled courses
export const getStudentCourses = async (req, res) => {
  try {
    const { studentId } = req.params;

    const courses = await Course.find({
      'enrolledStudents.studentId': studentId,
      'enrolledStudents.status': 'active'
    })
      .populate('professor', 'fullName email avatar')
      .sort({ createdAt: -1 });

    res.json({ courses });
  } catch (error) {
    console.error('Get student courses error:', error);
    res.status(500).json({ error: 'Failed to fetch student courses' });
  }
};

// Get professor's courses
export const getProfessorCourses = async (req, res) => {
  try {
    const { professorId } = req.params;

    const courses = await Course.find({ professor: professorId })
      .populate('professor', 'fullName email avatar')
      .sort({ createdAt: -1 });

    res.json({ courses });
  } catch (error) {
    console.error('Get professor courses error:', error);
    res.status(500).json({ error: 'Failed to fetch professor courses' });
  }
};

// Get all students in a course
export const getCourseStudents = async (req, res) => {
  try {
    const { courseId } = req.params;

    const course = await Course.findById(courseId)
      .populate('enrolledStudents.studentId', 'fullName email studentId avatar');

    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    const activeStudents = course.enrolledStudents.filter(s => s.status === 'active');

    res.json({ students: activeStudents });
  } catch (error) {
    console.error('Get course students error:', error);
    res.status(500).json({ error: 'Failed to fetch course students' });
  }
};

// Get all assignments for a course
export const getCourseAssignments = async (req, res) => {
  try {
    const { courseId } = req.params;

    const assignments = await Assignment.find({ courseId, status: 'published' })
      .populate('createdBy', 'fullName email')
      .sort({ dueDate: 1 }); // Sort by due date ascending

    // If user is a student, get their submission status for each assignment
    if (req.user.role === 'student') {
      const assignmentsWithSubmissions = await Promise.all(
        assignments.map(async (assignment) => {
          const submission = await Submission.findOne({
            assignmentId: assignment._id,
            studentId: req.user.userId
          });
          
          const assignmentObj = assignment.toObject();
          return {
            ...assignmentObj,
            userSubmission: submission ? {
              id: submission._id,
              status: submission.status,
              submittedAt: submission.submittedAt,
              grade: submission.grade,
              feedback: submission.feedback
            } : null,
            isOverdue: new Date() > new Date(assignment.dueDate) && !submission
          };
        })
      );
      
      return res.json({ assignments: assignmentsWithSubmissions });
    }

    // For professors/admins, include submission statistics
    const assignmentsWithStats = await Promise.all(
      assignments.map(async (assignment) => {
        const totalSubmissions = await Submission.countDocuments({
          assignmentId: assignment._id
        });
        
        const submittedCount = await Submission.countDocuments({
          assignmentId: assignment._id,
          status: { $in: ['submitted', 'reviewed', 'graded'] }
        });
        
        const assignmentObj = assignment.toObject();
        return {
          ...assignmentObj,
          totalSubmissions,
          submittedCount
        };
      })
    );

    res.json({ assignments: assignmentsWithStats });
  } catch (error) {
    console.error('Get course assignments error:', error);
    res.status(500).json({ error: 'Failed to fetch course assignments' });
  }
};

// Get course analytics
export const getCourseAnalytics = async (req, res) => {
  try {
    const { courseId } = req.params;

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Get all assignments for the course
    const assignments = await Assignment.find({ courseId });

    // Get submission statistics
    const submissionStats = await Promise.all(
      assignments.map(async (assignment) => {
        const submissions = await Submission.find({ assignmentId: assignment._id });
        
        const total = course.enrolledStudents.filter(s => s.status === 'active').length;
        const submitted = submissions.filter(s => s.status === 'submitted' || s.status === 'acknowledged' || s.status === 'graded').length;
        const pending = total - submitted;
        const acknowledged = submissions.filter(s => s.isAcknowledged).length;
        
        return {
          assignmentId: assignment._id,
          assignmentTitle: assignment.title,
          total,
          submitted,
          pending,
          acknowledged,
          submissionRate: total > 0 ? ((submitted / total) * 100).toFixed(2) : 0
        };
      })
    );

    const analytics = {
      totalStudents: course.enrolledCount,
      totalAssignments: assignments.length,
      activeAssignments: assignments.filter(a => a.status === 'published').length,
      submissionStats
    };

    res.json({ analytics });
  } catch (error) {
    console.error('Get course analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch course analytics' });
  }
};

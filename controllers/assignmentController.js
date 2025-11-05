import Assignment from '../models/Assignment.js';
import Submission from '../models/Submission.js';
import Group from '../models/Group.js';
import Course from '../models/Course.js';

// Create assignment (Admin only)
export const createAssignment = async (req, res) => {
  try {
    const { title, description, dueDate, courseId, onedriveLink, isForAll, groupIds, submissionType, maxPoints, instructions, requiresAcknowledgment } = req.body;
    const createdBy = req.user.userId;
    
    // Validate courseId
    if (!courseId) {
      return res.status(400).json({ error: 'Course ID is required' });
    }
    
    // Create assignment
    const assignment = await Assignment.create({
      title,
      description,
      dueDate,
      courseId,
      onedriveLink,
      createdBy,
      isForAll,
      assignedGroups: isForAll ? [] : (groupIds || []),
      submissionType: submissionType || 'individual',
      maxPoints: maxPoints || 100,
      instructions,
      requiresAcknowledgment: requiresAcknowledgment || false
    });
    
    await assignment.populate('createdBy', 'fullName email');
    
    res.status(201).json({
      message: 'Assignment created successfully',
      assignment
    });
  } catch (error) {
    console.error('Create assignment error:', error);
    res.status(500).json({ error: 'Failed to create assignment' });
  }
};

// Get all assignments (Admin/Professor)
export const getAllAssignments = async (req, res) => {
  try {
    const assignments = await Assignment.find()
      .populate('createdBy', 'fullName email')
      .populate('courseId', 'courseName courseCode')
      .sort({ dueDate: -1 });
    
    // Get submission stats for each assignment
    const assignmentsWithStats = await Promise.all(
      assignments.map(async (assignment) => {
        const submittedCount = await Submission.countDocuments({
          assignmentId: assignment._id,
          status: { $in: ['submitted', 'reviewed', 'graded'] }
        });
        
        const gradedCount = await Submission.countDocuments({
          assignmentId: assignment._id,
          status: 'graded'
        });
        
        // Get total enrolled students in the course
        let totalStudents = 0;
        if (assignment.courseId) {
          const course = await Course.findById(assignment.courseId);
          if (course) {
            totalStudents = course.enrolledStudents.filter(e => e.status === 'active').length;
          }
        }
        
        const assignmentObj = assignment.toObject();
        return {
          id: assignmentObj.id || assignmentObj._id.toString(),
          title: assignmentObj.title,
          description: assignmentObj.description,
          due_date: assignmentObj.dueDate,
          onedrive_link: assignmentObj.onedriveLink,
          created_by: assignmentObj.createdBy,
          creator_name: assignment.createdBy?.fullName,
          course_name: assignment.courseId?.courseName,
          course_code: assignment.courseId?.courseCode,
          submitted_count: submittedCount,
          graded_count: gradedCount,
          total_students: totalStudents,
          pending_count: totalStudents - submittedCount,
          createdAt: assignmentObj.createdAt,
          updatedAt: assignmentObj.updatedAt
        };
      })
    );
    
    res.json({ assignments: assignmentsWithStats });
  } catch (error) {
    console.error('Get assignments error:', error);
    res.status(500).json({ error: 'Failed to fetch assignments' });
  }
};

// Get assignments for student
export const getStudentAssignments = async (req, res) => {
  try {
    const userId = req.user.userId;
    
    // Get courses where student is enrolled
    const enrolledCourses = await Course.find({
      'enrolledStudents.studentId': userId,
      'enrolledStudents.status': 'active'
    }).select('_id courseName courseCode');
    
    const courseIds = enrolledCourses.map(c => c._id);
    
    if (courseIds.length === 0) {
      return res.json({ assignments: [] });
    }
    
    // Get all assignments for enrolled courses
    const assignments = await Assignment.find({
      courseId: { $in: courseIds }
    })
      .populate('createdBy', 'fullName email')
      .populate('courseId', 'courseName courseCode')
      .sort({ dueDate: -1 });
    
    // Get submission status for each assignment
    const assignmentsWithStatus = await Promise.all(
      assignments.map(async (assignment) => {
        const submission = await Submission.findOne({
          assignmentId: assignment._id,
          studentId: userId
        });
        
        const assignmentObj = assignment.toObject();
        return {
          id: assignmentObj.id || assignmentObj._id.toString(),
          title: assignmentObj.title,
          description: assignmentObj.description,
          due_date: assignmentObj.dueDate,
          onedrive_link: assignmentObj.onedriveLink,
          created_by: assignmentObj.createdBy,
          creator_name: assignment.createdBy?.fullName,
          course_name: assignment.courseId?.courseName,
          course_code: assignment.courseId?.courseCode,
          courseId: assignmentObj.courseId,
          status: submission?.status || 'pending',
          grade: submission?.grade,
          feedback: submission?.feedback,
          submitted_at: submission?.submittedAt,
          reviewed_at: submission?.reviewedAt,
          createdAt: assignmentObj.createdAt,
          updatedAt: assignmentObj.updatedAt
        };
      })
    );
    
    res.json({ assignments: assignmentsWithStatus });
  } catch (error) {
    console.error('Get student assignments error:', error);
    res.status(500).json({ error: 'Failed to fetch assignments' });
  }
};

// Update assignment (Admin only)
export const updateAssignment = async (req, res) => {
  try {
    const { assignmentId } = req.params;
    const { title, description, dueDate, onedriveLink } = req.body;
    
    const updateData = {};
    if (title !== undefined) updateData.title = title;
    if (description !== undefined) updateData.description = description;
    if (dueDate !== undefined) updateData.dueDate = dueDate;
    if (onedriveLink !== undefined) updateData.onedriveLink = onedriveLink;
    
    const assignment = await Assignment.findByIdAndUpdate(
      assignmentId,
      updateData,
      { new: true }
    ).populate('createdBy', 'fullName email');
    
    if (!assignment) {
      return res.status(404).json({ error: 'Assignment not found' });
    }
    
    res.json({
      message: 'Assignment updated successfully',
      assignment
    });
  } catch (error) {
    console.error('Update assignment error:', error);
    res.status(500).json({ error: 'Failed to update assignment' });
  }
};

// Delete assignment (Admin only)
export const deleteAssignment = async (req, res) => {
  try {
    const { assignmentId } = req.params;
    
    await Assignment.findByIdAndDelete(assignmentId);
    // Submissions will be handled by cascade or manually if needed
    await Submission.deleteMany({ assignmentId });
    
    res.json({ message: 'Assignment deleted successfully' });
  } catch (error) {
    console.error('Delete assignment error:', error);
    res.status(500).json({ error: 'Failed to delete assignment' });
  }
};

// Get assignment details with submission stats (Admin/Professor)
export const getAssignmentDetails = async (req, res) => {
  try {
    const { assignmentId } = req.params;
    
    // Get assignment info with course
    const assignment = await Assignment.findById(assignmentId)
      .populate('createdBy', 'fullName email')
      .populate('courseId', 'courseName courseCode');
    
    if (!assignment) {
      return res.status(404).json({ error: 'Assignment not found' });
    }
    
    // Get all enrolled students in the course
    const course = await Course.findById(assignment.courseId)
      .populate('enrolledStudents.studentId', 'fullName email studentId');
    
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }
    
    // Get active enrolled students
    const enrolledStudents = course.enrolledStudents.filter(e => e.status === 'active' && e.studentId);
    
    // Get submissions for each student
    const submissionsData = await Promise.all(
      enrolledStudents.map(async (enrollment) => {
        const student = enrollment.studentId;
        
        // Skip if student is null or undefined
        if (!student || !student._id) {
          return null;
        }
        
        const submission = await Submission.findOne({
          assignmentId,
          studentId: student._id
        })
          .populate('submittedBy', 'fullName')
          .populate('reviewedBy', 'fullName');
        
        return {
          student_id: student._id,
          student_name: student.fullName || 'Unknown',
          student_email: student.email || 'N/A',
          student_roll: student.studentId || 'N/A',
          status: submission?.status || 'pending',
          submitted_at: submission?.submittedAt,
          reviewed_at: submission?.reviewedAt,
          submitted_by_name: submission?.submittedBy?.fullName,
          reviewed_by_name: submission?.reviewedBy?.fullName,
          grade: submission?.grade,
          feedback: submission?.feedback,
          file_count: submission?.uploadedFiles?.length || 0,
          submission_id: submission?._id,
          submission_notes: submission?.submissionNotes
        };
      })
    );
    
    // Filter out null entries
    const validSubmissions = submissionsData.filter(s => s !== null);
    
    // Calculate stats
    const totalStudents = enrolledStudents.length;
    const submittedCount = validSubmissions.filter(s => ['submitted', 'reviewed', 'graded'].includes(s.status)).length;
    const gradedCount = validSubmissions.filter(s => s.status === 'graded').length;
    
    res.json({
      assignment: {
        id: assignment.id || assignment._id.toString(),
        title: assignment.title,
        description: assignment.description,
        due_date: assignment.dueDate,
        onedrive_link: assignment.onedriveLink,
        created_by: assignment.createdBy,
        creator_name: assignment.createdBy?.fullName,
        course_name: assignment.courseId?.courseName,
        course_code: assignment.courseId?.courseCode,
        createdAt: assignment.createdAt,
        updatedAt: assignment.updatedAt
      },
      stats: {
        total_students: totalStudents,
        submitted_count: submittedCount,
        graded_count: gradedCount,
        pending_count: totalStudents - submittedCount
      },
      submissions: validSubmissions
    });
  } catch (error) {
    console.error('Get assignment details error:', error);
    res.status(500).json({ error: 'Failed to fetch assignment details' });
  }
};

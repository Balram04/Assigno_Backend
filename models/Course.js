import mongoose from 'mongoose';

const courseSchema = new mongoose.Schema({
  courseCode: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    uppercase: true
  },
  courseName: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  department: {
    type: String,
    trim: true
  },
  semester: {
    type: String,
    enum: ['Fall', 'Spring', 'Summer', 'Winter'],
    required: true
  },
  year: {
    type: Number,
    required: true
  },
  credits: {
    type: Number,
    default: 3
  },
  professor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  enrolledStudents: [{
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    enrolledAt: {
      type: Date,
      default: Date.now
    },
    status: {
      type: String,
      enum: ['active', 'dropped', 'completed'],
      default: 'active'
    }
  }],
  maxStudents: {
    type: Number,
    default: 50
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'archived'],
    default: 'active'
  },
  coverImage: {
    type: String,
    default: ''
  },
  color: {
    type: String,
    default: '#6366f1' // Indigo color
  },
  scheduleInfo: {
    days: [String],
    time: String,
    location: String
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for id
courseSchema.virtual('id').get(function() {
  return this._id.toHexString();
});

// Virtual for enrolled count
courseSchema.virtual('enrolledCount').get(function() {
  return this.enrolledStudents ? this.enrolledStudents.filter(s => s.status === 'active').length : 0;
});

// Indexes for performance
courseSchema.index({ professor: 1 });
courseSchema.index({ courseCode: 1 }, { unique: true });
courseSchema.index({ 'enrolledStudents.studentId': 1 });
courseSchema.index({ status: 1 });

const Course = mongoose.model('Course', courseSchema);

export default Course;

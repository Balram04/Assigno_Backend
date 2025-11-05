import mongoose from 'mongoose';

const assignmentSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  dueDate: {
    type: Date,
    required: true
  },
  courseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: true
  },
  submissionType: {
    type: String,
    enum: ['individual', 'group'],
    default: 'individual',
    required: true
  },
  maxPoints: {
    type: Number,
    default: 100
  },
  attachments: [{
    filename: String,
    fileUrl: String,
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
  instructions: {
    type: String,
    trim: true
  },
  requiresAcknowledgment: {
    type: Boolean,
    default: false
  },
  onedriveLink: {
    type: String,
    trim: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  status: {
    type: String,
    enum: ['draft', 'published', 'closed'],
    default: 'published'
  },
  isForAll: {
    type: Boolean,
    default: false
  },
  assignedGroups: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Group'
  }]
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for id (to match frontend expectations)
assignmentSchema.virtual('id').get(function() {
  return this._id.toHexString();
});

// Indexes for performance
assignmentSchema.index({ createdBy: 1 });
assignmentSchema.index({ courseId: 1 });
assignmentSchema.index({ dueDate: 1 });
assignmentSchema.index({ assignedGroups: 1 });
assignmentSchema.index({ status: 1 });

const Assignment = mongoose.model('Assignment', assignmentSchema);

export default Assignment;

import mongoose from 'mongoose';

const CodebaseSymbolSchema = new mongoose.Schema(
  {
    kind: { type: String, trim: true, maxlength: 40 },
    name: { type: String, trim: true, maxlength: 160 },
    line: { type: Number, min: 1 },
  },
  { _id: false }
);

const CodebaseFileSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CodebaseProject',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    filePath: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
    directory: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    language: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    lineCount: {
      type: Number,
      required: true,
      min: 0,
    },
    contentHash: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    content: {
      type: String,
      required: true,
    },
    imports: {
      type: [String],
      default: [],
    },
    symbols: {
      type: [CodebaseSymbolSchema],
      default: [],
    },
    indexingStatus: {
      type: String,
      enum: ['pending', 'indexed', 'skipped', 'failed'],
      default: 'pending',
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

CodebaseFileSchema.index({ projectId: 1, filePath: 1 }, { unique: true });
CodebaseFileSchema.index({ userId: 1, projectId: 1, indexingStatus: 1 });
CodebaseFileSchema.index({ projectId: 1, imports: 1 });

export const CodebaseFile =
  mongoose.models.CodebaseFile || mongoose.model('CodebaseFile', CodebaseFileSchema);

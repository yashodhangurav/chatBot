import mongoose from 'mongoose';

const CodebaseChunkSchema = new mongoose.Schema(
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
    fileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CodebaseFile',
      required: true,
      index: true,
    },
    filePath: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    chunkContent: {
      type: String,
      required: true,
    },
    startLine: {
      type: Number,
      required: true,
      min: 1,
    },
    endLine: {
      type: Number,
      required: true,
      min: 1,
    },
    language: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    symbolNames: {
      type: [String],
      default: [],
    },
    contentHash: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    embedding: {
      type: [Number],
      default: undefined,
    },
    embeddingModel: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null,
    },
    indexedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

CodebaseChunkSchema.index({ projectId: 1, userId: 1, filePath: 1, chunkIndex: 1 });
CodebaseChunkSchema.index({ projectId: 1, fileId: 1, chunkIndex: 1 }, { unique: true });
CodebaseChunkSchema.index({ projectId: 1, userId: 1, contentHash: 1 });

export const CodebaseChunk =
  mongoose.models.CodebaseChunk || mongoose.model('CodebaseChunk', CodebaseChunkSchema);

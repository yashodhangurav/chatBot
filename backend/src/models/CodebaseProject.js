import mongoose from 'mongoose';

const CodebaseProjectSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    projectName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    sourceType: {
      type: String,
      enum: ['zip', 'github'],
      required: true,
    },
    repositoryUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    branch: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null,
    },
    status: {
      type: String,
      enum: [
        'queued',
        'downloading',
        'extracting',
        'scanning',
        'chunking',
        'embedding',
        'storing',
        'completed',
        'failed',
        'cancelled',
        // Legacy compatibility statuses
        'pending',
        'indexing',
        'ready',
      ],
      default: 'queued',
    },
    currentJobId: {
      type: String,
      trim: true,
      maxlength: 80,
      default: null,
    },
    currentStage: {
      type: String,
      trim: true,
      maxlength: 40,
      default: 'queued',
    },
    statusMessage: {
      type: String,
      trim: true,
      maxlength: 500,
      default: 'Queued for processing',
    },
    languages: {
      type: [String],
      default: [],
    },
    frameworks: {
      type: [String],
      default: [],
    },
    dependencies: {
      type: [String],
      default: [],
    },
    entryPoints: {
      type: [String],
      default: [],
    },
    configFiles: {
      type: [String],
      default: [],
    },
    projectSummary: {
      type: String,
      default: '',
      maxlength: 4000,
    },
    totalFiles: {
      type: Number,
      default: 0,
      min: 0,
    },
    processedFiles: {
      type: Number,
      default: 0,
      min: 0,
    },
    skippedFiles: {
      type: Number,
      default: 0,
      min: 0,
    },
    failedFiles: {
      type: Number,
      default: 0,
      min: 0,
    },
    indexedFiles: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalChunks: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalEmbeddingOps: {
      type: Number,
      default: 0,
      min: 0,
    },
    generatedEmbeddings: {
      type: Number,
      default: 0,
      min: 0,
    },
    storedChunks: {
      type: Number,
      default: 0,
      min: 0,
    },
    failedBatches: {
      type: Number,
      default: 0,
      min: 0,
    },
    cancelRequested: {
      type: Boolean,
      default: false,
    },
    lastProgressAt: {
      type: Date,
      default: null,
    },
    embeddingProvider: {
      type: String,
      trim: true,
      maxlength: 40,
      default: 'ollama',
    },
    embeddingModel: {
      type: String,
      trim: true,
      maxlength: 120,
      default: 'nomic-embed-text',
    },
    vectorSearchMode: {
      type: String,
      enum: ['atlas_vector', 'cosine_local', 'lexical_fallback', 'pending'],
      default: 'pending',
    },
    indexingError: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },
    lastIndexedAt: {
      type: Date,
      default: null,
    },
    archiveStorageKey: {
      type: String,
      trim: true,
      maxlength: 512,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

CodebaseProjectSchema.index({ userId: 1, updatedAt: -1 });
CodebaseProjectSchema.index({ userId: 1, projectName: 1 });

export const CodebaseProject =
  mongoose.models.CodebaseProject || mongoose.model('CodebaseProject', CodebaseProjectSchema);

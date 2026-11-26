import mongoose from 'mongoose';

const AttachmentDocumentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      default: null,
      index: true,
    },
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      default: null,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    kind: {
      type: String,
      enum: ['image', 'code', 'document', 'file'],
      required: true,
      default: 'image',
    },
    mimeType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    size: {
      type: Number,
      required: true,
      min: 0,
    },
    width: {
      type: Number,
      min: 1,
    },
    height: {
      type: Number,
      min: 1,
    },
    sha256: {
      type: String,
      trim: true,
      maxlength: 64,
    },
    storageKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 512,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

AttachmentDocumentSchema.index({ userId: 1, createdAt: -1 });

export const Attachment =
  mongoose.models.Attachment || mongoose.model('Attachment', AttachmentDocumentSchema);

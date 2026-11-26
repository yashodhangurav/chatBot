import mongoose from 'mongoose';

const AttachmentSchema = new mongoose.Schema(
  {
    attachmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Attachment' },
    id: { type: String, trim: true, maxlength: 100 },
    name: { type: String, required: true, trim: true, maxlength: 255 },
    kind: { type: String, enum: ['image', 'code', 'document', 'file'], default: 'image' },
    mimeType: { type: String, required: true, trim: true, maxlength: 120 },
    size: { type: Number, required: true, min: 0 },
    width: { type: Number, min: 1 },
    height: { type: Number, min: 1 },
    url: { type: String, trim: true, maxlength: 1000 },
  },
  { _id: false }
);

const MessageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: ['user', 'assistant', 'system'],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    model: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    provider: {
      type: String,
      enum: ['gemini', 'groq', 'ollama'],
    },
    mode: {
      type: String,
      enum: ['ask', 'agent'],
      default: 'ask',
    },
    agentData: {
      type: mongoose.Schema.Types.Mixed,
    },
    attachments: {
      type: [AttachmentSchema],
      default: undefined,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

MessageSchema.index({ conversationId: 1, createdAt: -1 });
MessageSchema.index({ userId: 1, createdAt: -1 });

export const Message = mongoose.models.Message || mongoose.model('Message', MessageSchema);

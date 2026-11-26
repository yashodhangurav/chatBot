import mongoose from 'mongoose';
import { connectDB } from '../config/database.js';
import { Conversation, Project } from '../models/index.js';
import { escapeRegex, sanitizePlainText, stripUnsafeMongoKeys } from '../utils/sanitize.js';
import { serializeProject } from '../utils/serializers.js';
import {
  createProjectSchema,
  updateProjectSchema,
} from '../validators/conversation.validator.js';

export async function listProjects(req, res, next) {
  try {
    await connectDB();
    const userId = req.auth.user.id;

    const [projects, counts] = await Promise.all([
      Project.find({ userId }).sort({ updatedAt: -1 }).lean(),
      Conversation.aggregate([
        {
          $match: {
            userId: new mongoose.Types.ObjectId(userId),
            projectId: { $ne: null },
            isArchived: false,
          },
        },
        { $group: { _id: '$projectId', count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = new Map(counts.map((item) => [String(item._id), Number(item.count || 0)]));

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      projects: projects.map((doc) => ({
        ...serializeProject(doc),
        conversationCount: countMap.get(String(doc._id)) || 0,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

export async function createProject(req, res, next) {
  try {
    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = createProjectSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid project payload.',
      });
    }

    const cleanName = sanitizePlainText(parsed.data.name, 100);
    if (!cleanName) {
      return res.status(400).json({ error: 'Project name cannot be empty.' });
    }

    const cleanDescription = sanitizePlainText(parsed.data.description || '', 400);

    await connectDB();
    const existing = await Project.findOne({
      userId: req.auth.user.id,
      name: { $regex: `^${escapeRegex(cleanName)}$`, $options: 'i' },
    }).lean();

    if (existing) {
      return res.status(409).json({
        error: 'A project with this name already exists.',
      });
    }

    const created = await Project.create({
      userId: req.auth.user.id,
      name: cleanName,
      description: cleanDescription,
    });

    return res.status(201).json({
      project: {
        ...serializeProject(created.toObject()),
        conversationCount: 0,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateProject(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid project ID.' });
    }

    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = updateProjectSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid project update payload.',
      });
    }

    await connectDB();
    const existing = await Project.findById(id).lean();
    if (!existing) {
      return res.status(404).json({ error: 'Project not found.' });
    }
    if (String(existing.userId) !== req.auth.user.id && req.auth.user.role !== 'admin') {
      return res.status(403).json({ error: 'You do not have permission to update this project.' });
    }

    const updates = {};
    if (parsed.data.name !== undefined) {
      const cleanName = sanitizePlainText(parsed.data.name, 100);
      if (!cleanName) {
        return res.status(400).json({ error: 'Project name cannot be empty.' });
      }
      const duplicate = await Project.findOne({
        _id: { $ne: id },
        userId: existing.userId,
        name: { $regex: `^${escapeRegex(cleanName)}$`, $options: 'i' },
      }).lean();
      if (duplicate) {
        return res.status(409).json({ error: 'A project with this name already exists.' });
      }
      updates.name = cleanName;
    }

    if (parsed.data.description !== undefined) {
      updates.description = sanitizePlainText(parsed.data.description, 400);
    }

    if (Object.keys(updates).length === 0) {
      return res.status(200).json({ project: serializeProject(existing) });
    }

    const updated = await Project.findByIdAndUpdate(
      id,
      { $set: updates },
      { returnDocument: 'after' }
    ).lean();

    return res.status(200).json({ project: serializeProject(updated) });
  } catch (err) {
    return next(err);
  }
}

export async function deleteProject(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid project ID.' });
    }

    await connectDB();
    const existing = await Project.findById(id).lean();
    if (!existing) {
      return res.status(404).json({ error: 'Project not found.' });
    }
    if (String(existing.userId) !== req.auth.user.id && req.auth.user.role !== 'admin') {
      return res.status(403).json({ error: 'You do not have permission to delete this project.' });
    }

    await Promise.all([
      Conversation.updateMany(
        { userId: existing.userId, projectId: id },
        { $set: { projectId: null } }
      ),
      Project.deleteOne({ _id: id }),
    ]);

    return res.status(200).json({ success: true });
  } catch (err) {
    return next(err);
  }
}

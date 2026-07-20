const express = require("express");
const Comment = require("../models/Comment");
const Task = require("../models/Task");
const requireLogin = require("../middleware/authMiddleware");

const router = express.Router();

// ADD COMMENT on a task
router.post("/:taskId", requireLogin, async (req, res) => {
  try {
    const { text } = req.body;
    const { taskId } = req.params;

    if (!text || text.trim() === "") {
      return res.status(400).json({ error: "Comment cannot be empty." });
    }

    const task = await Task.findById(taskId);
    if (!task) {
      return res.status(404).json({ error: "Task not found." });
    }

    const newComment = new Comment({
      text,
      author: req.session.userId,
      task: taskId
    });

    await newComment.save();

    const populatedComment = await newComment.populate("author", "name email");

    // WebSocket se real-time notification
    const io = req.app.get("io");
    io.emit("commentAdded", populatedComment);

    res.status(201).json(populatedComment);
  } catch (error) {
    res.status(500).json({ error: "Something went wrong: " + error.message });
  }
});

// GET ALL COMMENTS for a task
router.get("/:taskId", requireLogin, async (req, res) => {
  try {
    const comments = await Comment.find({ task: req.params.taskId })
      .populate("author", "name email")
      .sort({ createdAt: 1 });

    res.json(comments);
  } catch (error) {
    res.status(500).json({ error: "Something went wrong: " + error.message });
  }
});

module.exports = router;
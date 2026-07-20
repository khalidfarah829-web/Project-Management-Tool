const express = require("express");
const Task = require("../models/Task");
const Project = require("../models/Project");
const requireLogin = require("../middleware/authMiddleware");

const router = express.Router();

// CREATE TASK inside a project
router.post("/:projectId", requireLogin, async (req, res) => {
  try {
    const { title, description, assignedTo } = req.body;
    const { projectId } = req.params;

    if (!title || title.trim() === "") {
      return res.status(400).json({ error: "Task title is required." });
    }

    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ error: "Project not found." });
    }

    // Check karo user is project ka member hai
    if (!project.members.includes(req.session.userId)) {
      return res.status(403).json({ error: "You are not a member of this project." });
    }

    const newTask = new Task({
      title,
      description: description || "",
      project: projectId,
      assignedTo: assignedTo || null,
      createdBy: req.session.userId
    });

    await newTask.save();

    const populatedTask = await newTask.populate([
      { path: "assignedTo", select: "name email" },
      { path: "createdBy", select: "name email" }
    ]);

    // WebSocket se real-time notification bhejo
    const io = req.app.get("io");
    io.emit("taskCreated", populatedTask);

    res.status(201).json(populatedTask);
  } catch (error) {
    res.status(500).json({ error: "Something went wrong: " + error.message });
  }
});

// GET ALL TASKS for a project
router.get("/:projectId", requireLogin, async (req, res) => {
  try {
    const tasks = await Task.find({ project: req.params.projectId })
      .populate("assignedTo", "name email")
      .populate("createdBy", "name email")
      .sort({ createdAt: -1 });

    res.json(tasks);
  } catch (error) {
    res.status(500).json({ error: "Something went wrong: " + error.message });
  }
});

// UPDATE TASK STATUS (drag between todo/in-progress/done)
router.patch("/:taskId/status", requireLogin, async (req, res) => {
  try {
    const { status } = req.body;

    if (!["todo", "in-progress", "done"].includes(status)) {
      return res.status(400).json({ error: "Invalid status value." });
    }

    const task = await Task.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ error: "Task not found." });
    }

    task.status = status;
    await task.save();

    const populatedTask = await task.populate([
      { path: "assignedTo", select: "name email" },
      { path: "createdBy", select: "name email" }
    ]);

    // WebSocket se sab ko update batao
    const io = req.app.get("io");
    io.emit("taskUpdated", populatedTask);

    res.json(populatedTask);
  } catch (error) {
    res.status(500).json({ error: "Something went wrong: " + error.message });
  }
});

// ASSIGN TASK to a user
router.patch("/:taskId/assign", requireLogin, async (req, res) => {
  try {
    const { userId } = req.body;

    const task = await Task.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ error: "Task not found." });
    }

    task.assignedTo = userId;
    await task.save();

    const populatedTask = await task.populate([
      { path: "assignedTo", select: "name email" },
      { path: "createdBy", select: "name email" }
    ]);

    // WebSocket se notification bhejo (assigned hone wale ko batane ke liye)
    const io = req.app.get("io");
    io.emit("taskAssigned", populatedTask);

    res.json(populatedTask);
  } catch (error) {
    res.status(500).json({ error: "Something went wrong: " + error.message });
  }
});

// DELETE TASK
router.delete("/:taskId", requireLogin, async (req, res) => {
  try {
    const task = await Task.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({ error: "Task not found." });
    }

    await task.deleteOne();

    const io = req.app.get("io");
    io.emit("taskDeleted", { taskId: req.params.taskId });

    res.json({ message: "Task deleted successfully." });
  } catch (error) {
    res.status(500).json({ error: "Something went wrong: " + error.message });
  }
});

module.exports = router;
const express = require("express");
const Project = require("../models/Project");
const requireLogin = require("../middleware/authMiddleware");

const router = express.Router();

// CREATE PROJECT
router.post("/", requireLogin, async (req, res) => {
  try {
    const { name, description } = req.body;

    if (!name || name.trim() === "") {
      return res.status(400).json({ error: "Project name is required." });
    }

    const newProject = new Project({
      name,
      description: description || "",
      owner: req.session.userId,
      members: [req.session.userId] // owner khud bhi member hai
    });

    await newProject.save();

    res.status(201).json(newProject);
  } catch (error) {
    res.status(500).json({ error: "Something went wrong: " + error.message });
  }
});

// GET ALL PROJECTS (jinme current user member hai)
router.get("/", requireLogin, async (req, res) => {
  try {
    const projects = await Project.find({ members: req.session.userId })
      .populate("owner", "name email")
      .populate("members", "name email")
      .sort({ createdAt: -1 });

    res.json(projects);
  } catch (error) {
    res.status(500).json({ error: "Something went wrong: " + error.message });
  }
});

// GET SINGLE PROJECT
router.get("/:projectId", requireLogin, async (req, res) => {
  try {
    const project = await Project.findById(req.params.projectId)
      .populate("owner", "name email")
      .populate("members", "name email");

    if (!project) {
      return res.status(404).json({ error: "Project not found." });
    }

    res.json(project);
  } catch (error) {
    res.status(500).json({ error: "Something went wrong: " + error.message });
  }
});

// ADD MEMBER to project (by email)
router.post("/:projectId/members", requireLogin, async (req, res) => {
  try {
    const { email } = req.body;
    const User = require("../models/User");

    const userToAdd = await User.findOne({ email });
    if (!userToAdd) {
      return res.status(404).json({ error: "No user found with that email." });
    }

    const project = await Project.findById(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: "Project not found." });
    }

    // Sirf owner hi members add kar sake
    if (project.owner.toString() !== req.session.userId.toString()) {
      return res.status(403).json({ error: "Only the project owner can add members." });
    }

    const alreadyMember = project.members.includes(userToAdd._id);
    if (alreadyMember) {
      return res.status(400).json({ error: "This user is already a member." });
    }

    project.members.push(userToAdd._id);
    await project.save();

    const updatedProject = await Project.findById(project._id)
      .populate("owner", "name email")
      .populate("members", "name email");

    res.json(updatedProject);
  } catch (error) {
    res.status(500).json({ error: "Something went wrong: " + error.message });
  }
});

module.exports = router;
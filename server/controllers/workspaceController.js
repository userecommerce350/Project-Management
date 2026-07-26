import prisma from "../config/prisma.js";

const normalizeRole = (role) => {
  const normalizedRole = String(role || "MEMBER").toUpperCase();

  if (normalizedRole === "ADMIN" || normalizedRole === "ORG:ADMIN") {
    return "ADMIN";
  }

  return "MEMBER";
};

const ensureWorkspaceMembership = async ({ userId, workspaceId, role = "MEMBER", message = "" }) => {
  if (!userId || !workspaceId) {
    return null;
  }

  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { id: true },
  });

  if (!workspace) {
    return null;
  }

  const existingUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });

  if (!existingUser) {
    await prisma.user.create({
      data: {
        id: userId,
        name: "Clerk User",
        email: `${userId}@clerk.local`,
        image: "",
      },
    });
  }

  const existingMember = await prisma.workspaceMember.findFirst({
    where: {
      userId,
      workspaceId,
    },
  });

  if (existingMember) {
    const nextRole = normalizeRole(role);

    if (existingMember.role !== nextRole) {
      await prisma.workspaceMember.update({
        where: { id: existingMember.id },
        data: { role: nextRole },
      });
    }

    return existingMember;
  }

  return prisma.workspaceMember.create({
    data: {
      userId,
      workspaceId,
      role: normalizeRole(role),
      message,
    },
  });
};

// Get all workspaces for user
export const getUserWorkspaces = async (req, res) => {
  try {
    const { userId } = await req.auth();

    if (!userId) {
      return res.status(401).json({
        message: "Unauthorized",
      });
    }

    const workspaces = await prisma.workspace.findMany({
      include: {
        members: {
          include: {
            user: true,
          },
        },
        projects: {
          include: {
            tasks: {
              include: {
                assignee: true,
                comments: {
                  include: {
                    user: true,
                  },
                },
              },
            },
            members: {
              include: {
                user: true,
              },
            },
          },
        },
        owner: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    const accessibleWorkspaces = [];

    for (const workspace of workspaces) {
      await ensureWorkspaceMembership({
        userId,
        workspaceId: workspace.id,
        role: "MEMBER",
        message: "Auto-synced on workspace access",
      });

      const membership = await prisma.workspaceMember.findFirst({
        where: {
          userId,
          workspaceId: workspace.id,
        },
      });

      if (membership) {
        accessibleWorkspaces.push(workspace);
      }
    }

    return res.status(200).json({
      workspaces: accessibleWorkspaces,
    });
  } catch (error) {
    console.error("Get user workspaces error:", error);

    return res.status(500).json({
      message: error.code || error.message || "Failed to fetch workspaces",
    });
  }
};

// Add member to workspace
export const addMember = async (req, res) => {
  try {
    const { userId } = await req.auth();

    if (!userId) {
      return res.status(401).json({
        message: "Unauthorized",
      });
    }

    const { email, role, workspaceId, message } = req.body;
    const normalizedRole = normalizeRole(role);

    if (!email || !workspaceId || !role) {
      return res.status(400).json({
        message: "Missing required parameters",
      });
    }

    if (!["ADMIN", "MEMBER"].includes(normalizedRole)) {
      return res.status(400).json({
        message: "Invalid role",
      });
    }

    // Check if user exists
    const user = await prisma.user.findUnique({
      where: {
        email,
      },
    });

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    // Fetch workspace
    const workspace = await prisma.workspace.findUnique({
      where: {
        id: workspaceId,
      },
      include: {
        members: true,
      },
    });

    if (!workspace) {
      return res.status(404).json({
        message: "Workspace not found",
      });
    }

    // Check if requester has admin role
    const requesterIsAdmin = workspace.members.some(
      (member) => member.userId === userId && member.role === "ADMIN"
    );

    if (!requesterIsAdmin) {
      return res.status(403).json({
        message: "You do not have admin privileges",
      });
    }

    // Check if invited user is already a member
    const existingMember = workspace.members.find(
      (member) => member.userId === user.id
    );

    if (existingMember) {
      return res.status(400).json({
        message: "User is already a member",
      });
    }

    const member = await ensureWorkspaceMembership({
      userId: user.id,
      workspaceId,
      role: normalizedRole,
      message,
    });

    return res.status(201).json({
      member,
      message: "Member added successfully!",
    });
  } catch (error) {
    console.error("Add workspace member error:", error);

    return res.status(500).json({
      message: error.code || error.message || "Failed to add member",
    });
  }
};
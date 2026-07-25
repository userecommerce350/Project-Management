import { Inngest } from "inngest";
import prisma from "../config/prisma.js";
import sendEmail from "../config/nodemailer.js";

// Create a client to send and receive events
export const inngest = new Inngest({ id: "project-management" });

// Inngets Function to save user data to a database
const syncUserCreation = inngest.createFunction(
    {
        id: 'sync-user-from-clerk',
        triggers: [{ event: 'clerk/user.created' }],
    },
    async ({ event }) => {
        const { data } = event
        await prisma.user.create({
            data: {
                id: data.id,
                email: data?.email_addresses[0]?.email_address,
                name: data?.first_name + " " + data?.last_name,
                image: data?.image_url,
            }
        })
    }
)

// Inngets Function to delete user data to a database
const syncUserDeletion = inngest.createFunction(
    {
        id: 'delete-user-with-clerk',
        triggers: [{ event: 'clerk/user.deleted' }],
    },
    async ({ event }) => {
        const { data } = event
        await prisma.user.delete({
            where: {
                id: data.id,
            }
        })
    }
)

// Inngets Function to update user data to a database
const syncUserUpdated = inngest.createFunction(
    {
        id: 'update-user-from-clerk',
        triggers: [{ event: 'clerk/user.updated' }],
    },
    async ({ event }) => {
        const { data } = event
        await prisma.user.update({
            where: {
                id: data.id
            },
            data: {
                email: data?.email_addresses[0]?.email_address,
                name: data?.first_name + " " + data?.last_name,
                image: data?.image_url,
            }
        })
    }
)

// Inngets Function to save workspace data to a database
const syncWorkspaceCreation = inngest.createFunction(
    {
        id: 'sync-workspace-from-clerk',
        triggers: [{ event: 'clerk/organization.created' }]
    },

    async ({ event }) => {
        const { data } = event;
        await prisma.workspace.create({
            data: {
                id: data.id,
                name: data.name,
                slug: data.slug,
                ownerId: data.created_by,
                image_url: data.image_url,
            }
        })

        // Add creator as ADMIN member
        await prisma.workspaceMember.create({
            data: {
                userId: data.created_by,
                workspaceId: data.id,
                role: "ADMIN"
            }
        })
    }
)

// Inngest Function to update workspace data in database
const syncWorkspaceUpdation = inngest.createFunction(
    {
        id: 'update-workspace-from-clerk',
        triggers: [{ event: 'clerk/organization.updated' }]
    },

    async ({ event }) => {
        const { data } = event;
        await prisma.workspace.update({
            where: {
                id: data.id,
            },
            data: {
                name: data.name,
                slug: data.slug,
                image_url: data.image_url,
            }
        })
    }
)

// Inngets Function to delete worksapce from database
const syncWorkspaceDeletion = inngest.createFunction(
    {
        id: 'delete-workspace-from-clerk',
        triggers: [{ event: 'clerk/organization.deleted' }]
    },

    async ({ event }) => {
        const { data } = event;
        await prisma.workspace.update({
            where: {
                id: data.id,
            },
        })
    }
)

// Inngest Function to save workspace member data to a database
const syncWorkspaceMemberCreation = inngest.createFunction(
    {
        id: 'sync-workspace-member-from-clerk',
        triggers: [{ event: 'clerk/organizationInvitation.updated' }]
    },

    async ({ event }) => {
        const { data } = event;
        await prisma.workspaceMember.update({
            data: {
                userId: data.user_id,
                workspaceId: data.organization_id,
                role: String(data.role_name).toUpperCase(),
            }
        })
    }
)

// Inngest Function to Send Email on Task Creation
const sendTaskAssignmentEmail = inngest.createFunction(
    {
        id: 'send-task-assignment-mail',
        triggers: [{ event: 'app/task.assigned' }]
    },
    async ({ event, step }) => {
        const { taskId, origin } = event.data;

        const task = await step.run('fetch-task', async () => {
            return prisma.task.findUnique({
                where: { id: taskId },
                include: { assignee: true, project: true },
            });
        });

        if (!task) {
            console.error("Task not found for assignment email:", taskId);
            return { skipped: true };
        }

        await step.run('send-assignment-email', async () => {
            await sendEmail({
                to: task.assignee.email,
                subject: `New Task Assignment in ${task.project.name}`,
                body: `
    <div style="max-width: 600px;">
        <h2>Hi ${task.assignee.name},</h2>
        <p style="font-size: 16px;">You've been assigned a new task:</p>
        <p style="font-size: 18px; font-weight: bold; color: #007bff; margin: 8px 0;">
            ${task.title}
        </p>
        <div style="border: 1px solid #ddd; padding: 12px 16px; border-radius: 6px; margin-bottom: 30px;">
            <p style="margin: 6px 0;"><strong>Description:</strong> ${task.description}</p>
            <p style="margin: 6px 0;"><strong>Due Date:</strong> ${new Date(task.due_date).toLocaleDateString()}</p>
        </div>
        <a href="${origin}" style="display: inline-block; background-color: #007bff; padding: 12px 24px; border-radius: 5px; color: #fff; font-weight: 600; font-size: 16px; text-decoration: none;">
            View Task
        </a>
        <p style="margin-top: 20px; font-size: 14px; color: #6c757d;">
            Please make sure to review and complete it before the due date.
        </p>
    </div>`,
            });
        });
        console.log("Assignment email sent.");

        const dueDate = new Date(task.due_date);
        if (dueDate > new Date()) {
            await step.sleepUntil("wait-for-the-due-date", dueDate);

            // FIXED: flattened — no step.run nested inside step.run
            const stillOpenTask = await step.run('check-if-task-is-completed', async () => {
                return prisma.task.findUnique({
                    where: { id: taskId },
                    include: { assignee: true, project: true },
                });
            });

            if (stillOpenTask && stillOpenTask.status !== "DONE") {
                await step.run('send-task-reminder-mail', async () => {
                    await sendEmail({
                        to: stillOpenTask.assignee.email,
                        subject: `Reminder for ${stillOpenTask.project.name}`,
                        body: `
    <div style="max-width: 600px;">
        <h2>Hi ${stillOpenTask.assignee.name},</h2>
        <p style="font-size: 16px;">You have a task due in ${stillOpenTask.project.name}:</p>
        <p style="font-size: 18px; font-weight: bold; color: #007bff; margin: 8px 0;">
            ${stillOpenTask.title}
        </p>
        <div style="border: 1px solid #ddd; padding: 12px 16px; border-radius: 6px; margin-bottom: 30px;">
            <p style="margin: 6px 0;"><strong>Description:</strong> ${stillOpenTask.description}</p>
            <p style="margin: 6px 0;"><strong>Due Date:</strong> ${new Date(stillOpenTask.due_date).toLocaleDateString()}</p>
        </div>
        <a href="${origin}" style="display: inline-block; background-color: #007bff; padding: 12px 24px; border-radius: 5px; color: #fff; font-weight: 600; font-size: 16px; text-decoration: none;">
            View Task
        </a>
        <p style="margin-top: 20px; font-size: 14px; color: #6c757d;">
            Please make sure to review and complete it before the due date.
        </p>
    </div>`,
                    });
                });
            }
        }

        return { sent: true };
    }
);

// Create an empty array where we'll export future Inngest functions
export const functions = [
    syncUserCreation,
    syncUserDeletion,
    syncUserUpdated,
    syncWorkspaceCreation,
    syncWorkspaceUpdation,
    syncWorkspaceDeletion,
    syncWorkspaceMemberCreation,
    sendTaskAssignmentEmail
];
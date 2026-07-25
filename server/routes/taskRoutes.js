import express from "express"
import { createTask, deleteTask, updateTask } from "../controllers/testController.js"

const taskRouter = express.Router()

taskRouter.post('/', createTask)
taskRouter.post('/:id', updateTask)
taskRouter.post('/delete', deleteTask)

export default taskRouter
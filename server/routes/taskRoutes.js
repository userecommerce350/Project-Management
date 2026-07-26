import express from "express"
import { createTask, deleteTask, updateTask } from "../controllers/teskController.js"

const taskRouter = express.Router()

taskRouter.post('/', createTask)
taskRouter.put('/delete', deleteTask)
taskRouter.post('/delete', deleteTask)
taskRouter.post('/:id', updateTask)
taskRouter.put('/:id', updateTask)

export default taskRouter
const cors = require('cors')
const express = require('express')
const app = express()
app.use(cors())
app.use(express.json())
app.post('/register', (req, res) =>{
    const {username, password} = req.body
    console.log(username)
    console.log(password)
    res.status(201).json({message: 'Registered'})
})
app.post('/login', (req, res) =>{
    const {username, password} = req.body
    console.log(username)
    console.log(password)
    res.status(201).json({message: 'Logged in'})
})
module.exports = app
const cors = require('cors')
const express = require('express')
const app = express()
app.use(cors())
app.use(express.json())
app.post('/login', (req, res) =>{
    const {username, password} = req.body
    console.log(username)
    console.log(password)
    res.status(201).json({status: true})
})
module.exports = app
require('./db')
const bcrypt = require('bcrypt')
const cors = require('cors')
const express = require('express')
const session = require('express-session')
const User = require('./models/User')
const app = express()
app.use(cors())
app.use(express.json())
app.use(session({secret: process.env.SECRET, resave: false, saveUninitialized: false}))
app.post('/register', async (req, res) =>{
    try{
        const {username, password} = req.body
        if(username.trim() && password.trim()){
            const user = await User.findOne({username: username.trim().toLowerCase()})
            if(!user){
                await User.create({username: username.trim().toLowerCase(), password: await bcrypt.hash(password.trim(), 10)})
                res.status(201).json({success: true})
            }else{
                res.status(409).json({success: false, message: `User ${username.trim()} already exist`})
            }
        }else{
            res.status(400).json({success: false, message: 'Incomplete field'})
        }
    }catch(err){
        res.status(500).json({success: false, message: `${err.message}`})
    }
})
app.post('/login', (req, res) =>{
    const {username, password} = req.body
    console.log(username)
    console.log(password)
    res.status(201).json({message: 'Logged in'})
})
module.exports = app
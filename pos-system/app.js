require('./db')
const bcrypt = require('bcrypt')
const cors = require('cors')
const express = require('express')
const User = require('./models/User')
const app = express()
app.use(cors())
app.use(express.json())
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
            res.status(400).json({success: false, message: 'Incomplete fields'})
        }
    }catch(err){
        res.status(500).json({success: false, message: `${err.message}`})
    }
})
app.post('/login', async (req, res) =>{
    try{
        const {username, password} = req.body
        if(username.trim() && password.trim()){
            const user = await User.findOne({username: username.trim().toLowerCase()})
            if(user){
                if(await bcrypt.compare(password.trim(), user.password)){
                    console.log(String(user._id))
                    res.status(200).json({success: true, id: user._id})
                }else{
                    res.status(401).json({success: false, message: 'Invalid password'})
                }
            }else{
                res.status(401).json({success: false, message: `User ${username} doesn't exist`})
            }
        }else{
            res.status(400).json({success: false, message: 'Incomplete fields'})
        }
    }catch(err){
        res.status(500).json({success: false, message: `${err.message}`})
    }
})
module.exports = app
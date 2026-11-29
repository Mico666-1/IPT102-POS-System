require('./db')
const bcrypt = require('bcrypt')
const cors = require('cors')
const express = require('express')
const User = require('./models/User')
const app = express()
app.use(cors())
app.use(express.json())
app.post('/register', async (req, res) =>
{
    const {username, password} = req.body
    try
    {
        if(username.trim() && password)
        {
            const user = await User.findOne({username: username.trim().toLowerCase()})
            if(!user)
            {
                await User.create({username: username.trim().toLowerCase(), password: await bcrypt.hash(password, 10)})
                const user = await User.findOne({username: username.trim().toLowerCase()})
                res.status(201).json({success: true, id: user._id})
            }
            else
            {
                res.status(409).json({success: false, message: `User ${username.trim()} already exist`})
            }
        }
        else
        {
            res.status(400).json({success: false, message: 'Incomplete fields'})
        }
    }
    catch(err)
    {
        res.status(500).json({success: false, message: `${err.message}`})
    }
})
app.post('/login', async (req, res) =>
{
    const {username, password} = req.body
    try
    {
        if(username.trim() && password)
        {
            const user = await User.findOne({username: username.trim().toLowerCase()})
            if(user)
            {
                if(await bcrypt.compare(password.trim(), user.password))
                {
                    res.status(200).json({success: true, id: user._id})
                }
                else
                {
                    res.status(401).json({success: false, message: 'Invalid password'})
                }
            }
            else
            {
                res.status(401).json({success: false, message: `User ${username.trim()} doesn't exist`})
            }
        }
        else
        {
            res.status(400).json({success: false, message: 'Incomplete fields'})
        }
    }
    catch(err)
    {
        res.status(500).json({success: false, message: `${err.message}`})
    }
})
module.exports = app
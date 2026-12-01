require('dotenv').config()

const cors = require('cors')
const bcrypt = require('bcrypt')
const express = require('express')
const mongoose = require('mongoose')
const session = require('express-session')

const app = express()

app.use(cors())
app.use(express.json())
app.use(session({secret: process.env.SECRET, resave: false, saveUninitialized: false}))

const userSchema = new mongoose.Schema
({
    username: {type: String},
    password: {type: String}
})

const User = mongoose.model('User', userSchema)

app.get('/', function(req, res)
{
    console.log('Pass')
    res.status(200).send()
})

app.post('/register', async function(req, res)
{
    try
    {
        const {username, password} = req.body
        const user = await User.findOne({username, username})
        if(!user)
        {
            await new User({username: username, password: await bcrypt.hash(password, 10)}).save()
            const newUser = await User.findOne({username, username})
            req.session._id = String(newUser._id)
            res.status(201).send()
        }
        else
        {
            res.status(409).send()
        }
    }
    catch(err)
    {
        console.log(err.message)
        res.status(500).send()
    }
})

try
{
    mongoose.connect(process.env.URI)
    app.listen(process.env.PORT, function(){console.log('Server activated successfully')})
}
catch(err)
{
    console.log(err.message)
}
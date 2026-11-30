require('dotenv').config()

const cors = require('cors')
const bcrypt = require('bcrypt')
const express = require('express')
const mongoose = require('mongoose')

const app = express()

app.use(cors())
app.use(express.json())

const userSchema = new mongoose.Schema
({
    username: {type: String, minlength: 8, maxlength: 32, trim: true, required: true},
    password: {type: String, required: true}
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
        await new User({username: username, password: await bcrypt.hash(password, 10)}).save()
        res.status(201).send()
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
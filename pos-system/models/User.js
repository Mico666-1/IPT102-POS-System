const mongoose = require('mongoose')
const userSchema = new mongoose.Schema
({
    username: {type: String, lowercase: true, trim: true, unique: true, required: true},
    password: {type: String, required: true}
})
module.exports = mongoose.model('User', userSchema)
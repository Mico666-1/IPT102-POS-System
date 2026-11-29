const mongoose = require('mongoose')
async function connect()
{
    try
    {
        await mongoose.connect(process.env.URI)
        console.log('Database connected')
    }
    catch
    {
        console.log('Database connection failed')
    }
}
connect()
module.exports = connect
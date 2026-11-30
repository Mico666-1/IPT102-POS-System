import {useNavigate} from 'react-router-dom'
import {useState} from 'react'

export default function Login()
{
    const url = import.meta.env.VITE_URL
    const navigate = useNavigate()
    const [username, setUsername] = useState()
    const [password, setPassword] = useState()
    async function login(event)
    {
        event.preventDefault()
    }
    async function register()
    {
        try
        {
            const res = await fetch(`${url}/register`,
            {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({username, password})
            })
            if(res.ok){location.reload()}
        }
        catch(err)
        {
            alert(err)
        }
    }
    return(
        <>
            <h1>Point of Sale System</h1>
            <form onSubmit={login}>
                <label>Username</label><input value={username} onChange={function(event){setUsername(event.target.value)}} />
                <label>Password</label><input type='password' value={password} onChange={function(event){setPassword(event.target.value)}} />
                <button>Log In</button>&nbsp;
                <button type='button' onClick={function(){register()}}>Register</button>&nbsp;
                <button type='button' onClick={function(){navigate('/about')}}>About</button>
            </form>
        </>
    )
}
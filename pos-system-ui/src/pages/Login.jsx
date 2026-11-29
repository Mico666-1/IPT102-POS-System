import {useNavigate} from 'react-router-dom'
import {useState} from 'react'

export default function Login(){
    const url = import.meta.env.VITE_API
    const navigate = useNavigate()
    const [username, setUsername] = useState('')
    const [password, setPassword] = useState('')
    async function register(){
        try{
            const response = await fetch(`${url}/register`, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({
                    username: username,
                    password: password
                })
            })
            const status = await response.json()
            if(status.success){
                console.log(status)
            }else{
                alert(status.message)
            }
            if(!status.success){alert(status.message)}
        }catch(err){
            alert('Request send failed.')
        }
    }
    async function login(event){
        event.preventDefault()
        try{
            const response = await fetch(`${url}/login`, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({
                    username: username,
                    password: password
                })
            })
            const status = await response.json()
            if(status.success){
                navigate('/main', {state: status.id})
            }else{
                alert(status.message)
            }
        }catch(err){
            alert('Request send failed.')
        }
    }
    return(
        <>
            <h1>Point of Sale System</h1>
            <form onSubmit={login} style={{display: 'flex', flexDirection: 'column', gap: '8px', paddingLeft: '20%', paddingRight: '20%'}}>
                <div style={{display: 'flex', flexDirection: 'column', textAlign: 'left'}}><label>Username</label><input id='username' name='username' value={username} onChange={(event) => setUsername(event.target.value)} /></div>
                <div style={{display: 'flex', flexDirection: 'column', textAlign: 'left'}}><label>Password</label><input id='password' type='password' name='password' value={password} onChange={(event) => setPassword(event.target.value)} /></div>
                <div style={{display: 'flex', justifyContent: 'center', marginTop: '24px', gap: '4px'}}>
                    <button>Log In</button>
                    <button type="button" onClick={() => register()}>Register</button>
                    <button type="button" onClick={() => navigate('/about')}>About</button>
                </div>
            </form>
        </>
    )
}
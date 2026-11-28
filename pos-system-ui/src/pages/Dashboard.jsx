import {useNavigate} from 'react-router-dom'

export default function Dashboard(){
    const navigate = useNavigate()
    return(
        <>
            <h1>Point of Sale System</h1>
            <form style={{display: 'flex', flexDirection: 'column', gap: '8px', paddingLeft: '20%', paddingRight: '20%'}}>
                <div style={{display: 'flex', flexDirection: 'column', textAlign: 'left'}}><label>Username</label><input /></div>
                <div style={{display: 'flex', flexDirection: 'column', textAlign: 'left'}}><label>Password</label><input type='password' /></div>
                <div style={{display: 'flex', justifyContent: 'center', marginTop: '24px', gap: '4px'}}>
                    <button>Log In</button>
                    <button type="button">Register</button>
                    <button type="button" onClick={() => navigate('/about')}>About</button>
                </div>
            </form>
        </>
    )
}
import {useNavigate} from 'react-router-dom'

export default function About()
{
    const navigate = useNavigate()
    return(
        <>
            <h1>About</h1>
            <div style={{display: 'flex', flexDirection: 'column', gap: '32px'}}>
                <p style={{textAlign: 'left'}}>This is a final project for Integrative Programming II by Michael Angelo De Vergara and Franz Buenaobra named "Point of Sale System". A very simple and easy to use POS system.</p>
                <p>2026 Infotech Development System Colleges, Inc.</p>
            </div>
            <div><button onClick={() => navigate(-1)}>Back</button></div>
        </>
    )
}
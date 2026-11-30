import {useNavigate} from 'react-router-dom'

export default function About()
{
    const navigate = useNavigate()
    return(
        <>
            <h2>About</h2>
            <p align='left'>This is a simple POS system developed by Michael Angelo M. De Vergara of BSIT III - Python for final project in Integrative Programming II.</p>
            <p>2026 Infotech Development System Colleges, Inc.</p>
            <div><button onClick={function(){navigate('/')}}>Back</button></div>
        </>
    )
}
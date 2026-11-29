import {useLocation, useNavigate} from 'react-router-dom'

export default function Main()
{
    const {state: id} = useLocation()
    const navigate = useNavigate()
    return(
        <>
            <h1>Point of Sale System</h1>
            <h2>{id}</h2>
            <div style={{display: 'flex', flexDirection: 'column', gap: '4px', paddingLeft: '4px', paddingRight: '4px'}}>
                <div style={{display: 'flex'}}><button style={{flex: 1, fontSize: '32px', padding: '16px'}}>Sell</button></div>
                <div style={{display: 'flex', gap: '4px'}}><button style={{flex: 1, fontSize: '24px'}}>Inventory</button><button style={{flex: 1, fontSize: '24px'}} onClick={() => navigate(-1)}>Back</button></div>
            </div>
        </>
    )
}
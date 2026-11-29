import {useLocation} from 'react-router-dom'
import {useState} from 'react'

export default function Main(){
    const {state: _id} = useLocation()
    const [id, setId] = useState(_id)
    return(
        <>
            <h1>Point of Sale System</h1>
            <div style={{display: 'flex', flexDirection: 'column', gap: '4px', paddingLeft: '4px', paddingRight: '4px'}}>
                <div style={{display: 'flex', gap: '4px'}}><button style={{flex: '1', fontSize: '32px', padding: '16px'}}>Sell</button></div>
                <div style={{display: 'flex', gap: '4px'}}><button style={{flex: '1', fontSize: '24px'}}>Inventory</button><button style={{flex: '1', fontSize: '24px'}}>Logout</button></div>
            </div>
        </>
    )
}
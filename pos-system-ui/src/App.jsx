import {BrowserRouter, Route, Routes} from 'react-router-dom'
import About from './pages/About'
import Login from './pages/Login'
import './App.css'

export default function App()
{
    return(
        <BrowserRouter>
            <Routes>
                <Route path='/' element={<Login />} />
                <Route path='/about' element={<About />} />
            </Routes>
        </BrowserRouter>
    )
}
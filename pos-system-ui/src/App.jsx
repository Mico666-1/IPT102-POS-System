import {BrowserRouter, Route, Routes} from 'react-router-dom'
import About from './pages/About'
import Dashboard from './pages/Dashboard'
import './App.css'

export default function App(){
    return(
        <BrowserRouter>
            <Routes>
                <Route path='/' element={<Dashboard />} />
                <Route path='/about' element={<About />} />
            </Routes>
        </BrowserRouter>
    )
}
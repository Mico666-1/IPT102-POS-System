import {BrowserRouter, Route, Routes} from 'react-router-dom'
import About from './pages/About'
import Main from './pages/Main'
import './App.css'

export default function App(){
    return(
        <BrowserRouter>
            <Routes>
                <Route path='/' element={<Main />} />
                <Route path='/about' element={<About />} />
            </Routes>
        </BrowserRouter>
    )
}
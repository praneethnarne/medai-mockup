import { Routes, Route } from "react-router-dom";
import Landing from "./pages/Landing.jsx";
import SignIn from "./pages/SignIn.jsx";
import SignUp from "./pages/SignUp.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Detect from "./pages/Detect.jsx";
import Result from "./pages/Result.jsx";
import Spot from "./pages/Spot.jsx";
import Cases from "./pages/Cases.jsx";
import Inside from "./pages/Inside.jsx";
import Present from "./pages/Present.jsx";
import About from "./pages/About.jsx";
import NotFound from "./pages/NotFound.jsx";
import PageChange from "./components/PageChange.jsx";

export default function App() {
  return (
    <PageChange>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/detect" element={<Detect />} />
        <Route path="/result/:id" element={<Result />} />
        <Route path="/spot/:id" element={<Spot />} />
        <Route path="/cases" element={<Cases />} />
        <Route path="/inside" element={<Inside />} />
        <Route path="/present" element={<Present />} />
        <Route path="/about" element={<About />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </PageChange>
  );
}

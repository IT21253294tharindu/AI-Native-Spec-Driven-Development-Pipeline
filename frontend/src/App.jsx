import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import NewPipeline from './pages/NewPipeline';
import PipelineDetail from './pages/PipelineDetail';
import AuditPage from './pages/AuditPage';

function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="pipelines/new" element={<NewPipeline />} />
        <Route path="pipelines/:id" element={<PipelineDetail />} />
        <Route path="audit" element={<AuditPage />} />
      </Route>
    </Routes>
  );
}

export default App;

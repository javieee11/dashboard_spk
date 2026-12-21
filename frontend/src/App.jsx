import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import SidebarLayout from './components/SidebarLayout';
import DashboardPage from './pages/DashboardPage';
import CriteriaPage from './pages/CriteriaPage';
import AlternativesPage from './pages/AlternativesPage';
import AhpPage from './pages/AhpPage';
import SawPage from './pages/SawPage';
import WpPage from './pages/WpPage';
import TopsisPage from './pages/TopsisPage';
import AhpTopsisPage from './pages/AhpTopsisPage';
import ComparisonPage from './pages/ComparisonPage';
import ConclusionPage from './pages/ConclusionPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<SidebarLayout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/criteria" element={<CriteriaPage />} />
          <Route path="/kriteria" element={<CriteriaPage />} />
          <Route path="/alternatives" element={<AlternativesPage />} />
          <Route path="/alternatif" element={<AlternativesPage />} />
          <Route path="/ahp" element={<AhpPage />} />
          <Route path="/saw" element={<SawPage />} />
          <Route path="/wp" element={<WpPage />} />
          <Route path="/topsis" element={<TopsisPage />} />
          <Route path="/ahp-topsis" element={<AhpTopsisPage />} />
          <Route path="/comparison" element={<ComparisonPage />} />
          <Route path="/perbandingan" element={<ComparisonPage />} />
          <Route path="/conclusion" element={<ConclusionPage />} />
          <Route path="/kesimpulan" element={<ConclusionPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

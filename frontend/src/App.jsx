import { Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';

// Pages
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProfilePage from './pages/ProfilePage';
import CreateReportPage from './pages/CreateReportPage';
import ReportsListPage from './pages/ReportsListPage';
import ReportDetailPage from './pages/ReportDetailPage';
import MyReportsPage from './pages/MyReportsPage';
import MyOffersPage from './pages/MyOffersPage';
import MyPetsPage from './pages/MyPetsPage';
import PetFormPage from './pages/PetFormPage';
import PetDetailPage from './pages/PetDetailPage';
import ClinicsDirectoryPage from './pages/ClinicsDirectoryPage';
import ClinicDetailPage from './pages/ClinicDetailPage';
import KnowledgeHubPage from './pages/KnowledgeHubPage';
import ArticleDetailPage from './pages/ArticleDetailPage';
import AdminDashboardPage from './pages/AdminDashboardPage';

// Pages that render their own full-width sections (no container wrapper)
const FULL_BLEED_ROUTES = ['/'];

export default function App() {
  const { pathname } = useLocation();
  const fullBleed = FULL_BLEED_ROUTES.includes(pathname);

  return (
    <div className="pp-app d-flex flex-column min-vh-100">
      <Navbar />
      <main id="main-content" className={`flex-grow-1 ${fullBleed ? '' : 'container py-4 py-lg-5'}`}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/reports" element={<ReportsListPage />} />
          <Route path="/reports/:id" element={<ReportDetailPage />} />
          <Route path="/clinics" element={<ClinicsDirectoryPage />} />
          <Route path="/clinics/:id" element={<ClinicDetailPage />} />
          <Route path="/guides" element={<KnowledgeHubPage />} />
          <Route path="/guides/:id" element={<ArticleDetailPage />} />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminDashboardPage />
              </AdminRoute>
            }
          />
          
          {/* Protected Routes */}
          <Route
            path="/pets"
            element={
              <ProtectedRoute>
                <MyPetsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-pets"
            element={
              <ProtectedRoute>
                <MyPetsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/pets/new"
            element={
              <ProtectedRoute>
                <PetFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/pets/:id"
            element={
              <ProtectedRoute>
                <PetDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/pets/:id/edit"
            element={
              <ProtectedRoute>
                <PetFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/new"
            element={
              <ProtectedRoute>
                <CreateReportPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports/:id/edit"
            element={
              <ProtectedRoute>
                <CreateReportPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-reports"
            element={
              <ProtectedRoute>
                <MyReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-volunteering"
            element={
              <ProtectedRoute>
                <MyOffersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />

          {/* 404 Fallback */}
          <Route
            path="*"
            element={
              <div className="text-center py-5">
                <h1 className="display-4 fw-bold text-muted">404</h1>
                <p className="lead">The page you requested was not found.</p>
              </div>
            }
          />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}

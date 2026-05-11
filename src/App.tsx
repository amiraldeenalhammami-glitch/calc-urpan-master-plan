import React, { useState } from 'react';
import AuthManager from './components/AuthManager';
import Dashboard from './components/Dashboard';
import AdminDashboard from './components/AdminDashboard';
import Calculator from './components/Calculator';
import { UserProject, UserProfile } from './lib/types';
import { User } from 'firebase/auth';

export default function App() {
  const [currentProject, setCurrentProject] = useState<UserProject | null>(null);
  const [isAdminView, setIsAdminView] = useState(false);

  return (
    <AuthManager>
      {(user, profile) => {
        if (isAdminView && (profile.role === 'admin' || profile.role === 'subadmin')) {
          return <AdminDashboard profile={profile} onBack={() => setIsAdminView(false)} />;
        }

        if (currentProject) {
          return (
            <Calculator 
              project={currentProject} 
              onBack={() => setCurrentProject(null)} 
            />
          );
        }

        return (
          <Dashboard 
            user={user} 
            profile={profile} 
            onProjectSelect={setCurrentProject}
            onAdminClick={() => setIsAdminView(true)}
          />
        );
      }}
    </AuthManager>
  );
}

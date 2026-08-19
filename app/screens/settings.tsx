import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { deleteAccount, getUserSettings, updateUserSettings, UserSettings } from '@/services/userService';
import { Storage } from '@/utils/storage';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';

const SettingsScreen = () => {
  const { signOut } = useAuth();
  const router = useRouter();
  const { showToast } = useToast();
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load user settings on mount
  useEffect(() => {
    console.log('⚙️ [Settings] Component mounted, checking auth state...');
    
    const loadSettings = async () => {
      try {
        console.log('⚙️ [Settings] Attempting to load settings...');
        const token = await Storage.getItem('auth_token');
        console.log('⚙️ [Settings] Token in loadSettings:', token ? 'Exists' : 'Not found');
        
        if (!token) {
          console.log('⚠️ [Settings] No token found, user might need to log in');
          showToast('Please log in to access settings', 'error');
          router.replace('/(auth)/login');
          return;
        }

        console.log('⚙️ [Settings] Fetching user settings...');
        const userSettings = await getUserSettings();
        console.log('✅ [Settings] Settings loaded successfully:', userSettings);
        setSettings(userSettings);
      } catch (error) {
        console.error('❌ [Settings] Failed to load settings:', error);
        showToast('Failed to load settings. Please try again.', 'error');
        router.replace('/(auth)/login');
      } finally {
        setIsLoading(false);
      }
    };

    loadSettings();
  }, [router]);


  // Handle nested notification settings update
  const handleNotificationSettingChange = async (key: keyof UserSettings['notifications'], value: boolean) => {
    console.log('Toggle clicked:', { key, value, currentSettings: settings });
    
    if (!settings) {
      console.error('Cannot update settings: settings is null');
      return;
    }
    
    try {
      // Create updated settings object
      const updatedSettings: UserSettings = {
        ...settings,
        notifications: {
          ...settings.notifications,
          [key]: value
        }
      };
      
      console.log('Updating settings to:', updatedSettings);
      
      // Update local state immediately for better UX
      setSettings(updatedSettings);
      
      // Call the API to update settings on the server
      const result = await updateUserSettings(updatedSettings);
      console.log('Server response:', result);
      
      // Update with the server's response to ensure consistency
      setSettings(result);
      
    } catch (error) {
      console.error('Failed to update notification settings:', error);
      // Revert to previous settings on error
      setSettings(settings);
      showToast('Failed to update notification settings. Please try again.', 'error');
    }
  };

  const handleLogout = async () => {
    try {
      await signOut();
      // The signOut function already handles navigation to login
    } catch (error) {
      console.error('Failed to sign out:', error);
      showToast('Failed to sign out. Please try again.', 'error');
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'Are you sure you want to delete your account? This action cannot be undone and all your data will be permanently lost.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              console.log('[UI DELETE ACCOUNT] User confirmed account deletion');
              setIsLoading(true);
              
              console.log('[UI DELETE ACCOUNT] Calling deleteAccount API...');
              await deleteAccount();
              
              console.log('[UI DELETE ACCOUNT] Account deletion successful, navigating to login');
              showToast('Account deleted successfully', 'success');
              // Navigate to login screen after successful deletion
              router.replace('/(auth)/login');
            } catch (error) {
              console.error('[UI DELETE ACCOUNT] Account deletion failed:', error);
              showToast('Failed to delete account. Please try again.', 'error');
            } finally {
              console.log('[UI DELETE ACCOUNT] Account deletion process completed');
              setIsLoading(false);
            }
          },
        },
      ]
    );
  };

  if (isLoading || !settings) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#000" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Settings</Text>
          <View style={styles.headerSpacer} />
        </View>
        <View style={[styles.loadingContainer, { flex: 1 }]}>
          <ActivityIndicator size="large" color="#651B55" />
          <Text style={styles.loadingText}>Loading settings...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settings</Text>
        <View style={styles.headerSpacer} />
      </View>
      <ScrollView style={styles.scrollView}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account</Text>
          
          <TouchableOpacity 
            style={styles.settingItem} 
            onPress={() => router.push('/(tabs)/profile')}
            disabled={isLoading}
          >
            <View style={styles.settingLeft}>
              <Ionicons name="person-outline" size={24} color={isLoading ? '#ccc' : '#333'} />
              <Text style={[styles.settingText, isLoading && styles.disabledText]}>Edit Profile</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Notifications</Text>
          
          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons 
                name="notifications-outline" 
                size={24} 
                color={isLoading ? '#ccc' : '#333'} 
              />
              <Text style={[styles.settingText, isLoading && styles.disabledText]}>
                New Matches
              </Text>
            </View>
            {isLoading ? (
              <ActivityIndicator color="#651B55" />
            ) : (
              <Switch
                trackColor={{ false: '#f4f3f4', true: '#e0d3e6' }}
                thumbColor="#651B55"
                value={settings.notifications.matches}
                onValueChange={(value) => handleNotificationSettingChange('matches', value)}
                disabled={isLoading}
              />
            )}
          </View>

          <View style={[styles.settingItem, styles.settingItemNested]}>
            <View style={styles.settingLeft}>
              <Ionicons 
                name="chatbubbles-outline" 
                size={24} 
                color={isLoading ? '#ccc' : '#333'} 
              />
              <Text style={[styles.settingText, isLoading && styles.disabledText]}>
                Messages
              </Text>
            </View>
            {isLoading ? (
              <ActivityIndicator color="#651B55" />
            ) : (
              <Switch
                trackColor={{ false: '#f4f3f4', true: '#e0d3e6' }}
                thumbColor="#651B55"
                value={settings.notifications.messages}
                onValueChange={(value) => handleNotificationSettingChange('messages', value)}
                disabled={isLoading}
              />
            )}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Safety & Privacy</Text>
          
          <TouchableOpacity 
            style={styles.settingItem} 
            onPress={() => router.push('/screens/blocked-users')}
          >
            <View style={styles.settingLeft}>
              <Ionicons name="shield-outline" size={24} color="#333" />
              <Text style={styles.settingText}>Blocked Users</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Support</Text>
          
          <TouchableOpacity 
            style={styles.settingItem} 
            onPress={() => router.push('/screens/help-support')}
          >
            <View style={styles.settingLeft}>
              <Ionicons name="help-circle-outline" size={24} color="#333" />
              <Text style={styles.settingText}>Help & Support</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#999" />
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <TouchableOpacity 
            style={[styles.settingItem, styles.logoutButton]} 
            onPress={handleLogout}
          >
            <Text style={styles.logoutText}>Log Out</Text>
            <Ionicons name="log-out-outline" size={20} color="#e74c3c" />
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <TouchableOpacity 
            style={[styles.settingItem, styles.deleteAccountButton]} 
            onPress={handleDeleteAccount}
            disabled={isLoading}
          >
            <Text style={styles.deleteAccountText}>Delete Account</Text>
            <Ionicons name="trash-outline" size={20} color="#e74c3c" />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
  },
  loadingText: {
    marginTop: 16,
    color: '#651B55',
    fontSize: 16,
  },
  disabledText: {
    color: '#ccc',
  },
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  scrollView: {
    flex: 1,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    paddingTop: 20,
    height: 100,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    paddingTop: 16,
  },
  backButton: {
    padding: 8,
    marginLeft: -8,
  },
  headerSpacer: {
    width: 24,
  },
  section: {
    backgroundColor: '#fff',
    marginBottom: 16,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#eee',
  },
  settingItemNested: {
    paddingLeft: 52,
    borderTopWidth: 1,
    borderTopColor: '#f5f5f5',
  },
  nestedText: {
    color: '#666',
    fontSize: 14,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#888',
    padding: 16,
    paddingBottom: 8,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  settingText: {
    fontSize: 16,
    color: '#333',
    marginLeft: 16,
  },
  logoutButton: {
    justifyContent: 'center',
    borderBottomWidth: 0,
  },
  logoutText: {
    color: '#e74c3c',
    fontSize: 16,
    fontWeight: '500',
    marginRight: 8,
  },
  deleteAccountButton: {
    justifyContent: 'center',
    borderBottomWidth: 0,
  },
  deleteAccountText: {
    color: '#e74c3c',
    fontSize: 16,
    fontWeight: '500',
    marginRight: 8,
  },
});

export default SettingsScreen;
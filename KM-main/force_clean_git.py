
import os
import shutil
import re

def force_cleanup_git():
    print(f"Current working directory: {os.getcwd()}")
    git_dir = ".git"
    
    if not os.path.exists(git_dir):
        print("FATAL: .git directory not found!")
        return

    # 1. Clean .git/config
    config_path = os.path.join(git_dir, "config")
    if os.path.exists(config_path):
        print("Backing up and cleaning .git/config...")
        shutil.copy2(config_path, config_path + ".bak_force")
        
        with open(config_path, 'r', encoding='utf-8', errors='ignore') as f:
            content = f.read()
        
        # Regex to remove [remote "origin"] section
        # It usually looks like:
        # [remote "origin"]
        #     url = ...
        #     fetch = ...
        pattern = r'\[remote "origin"\][^\[]*'
        new_content = re.sub(pattern, '', content, flags=re.MULTILINE|re.DOTALL)
        
        if len(new_content) != len(content):
            with open(config_path, 'w', encoding='utf-8') as f:
                f.write(new_content)
            print("Successfully removed 'origin' from .git/config")
        else:
            print("'origin' config not found or regex failed.")
    
    # 2. Force remove refs/remotes/origin
    refs_origin = os.path.join(git_dir, "refs", "remotes", "origin")
    if os.path.exists(refs_origin):
        print(f"Removing directory: {refs_origin}")
        try:
            shutil.rmtree(refs_origin)
            print("Successfully removed refs/remotes/origin")
        except Exception as e:
            print(f"Failed to remove {refs_origin}: {e}")
    else:
        print(f"Directory not found: {refs_origin}")

    # 3. Force remove logs/refs/remotes/origin
    logs_origin = os.path.join(git_dir, "logs", "refs", "remotes", "origin")
    if os.path.exists(logs_origin):
        print(f"Removing directory: {logs_origin}")
        try:
            shutil.rmtree(logs_origin)
            print("Successfully removed logs/refs/remotes/origin")
        except Exception as e:
            print(f"Failed to remove {logs_origin}: {e}")
            
    # 4. Clean packed-refs again just in case
    packed_refs_path = os.path.join(git_dir, "packed-refs")
    if os.path.exists(packed_refs_path):
        print("Cleaning packed-refs...")
        try:
            with open(packed_refs_path, 'r') as f:
                lines = f.readlines()
            
            new_lines = [line for line in lines if "refs/remotes/origin" not in line]
            
            if len(new_lines) < len(lines):
                with open(packed_refs_path, 'w') as f:
                    f.writelines(new_lines)
                print(f"Removed {len(lines) - len(new_lines)} lines from packed-refs")
        except Exception as e:
            print(f"Error cleaning packed-refs: {e}")

if __name__ == "__main__":
    force_cleanup_git()

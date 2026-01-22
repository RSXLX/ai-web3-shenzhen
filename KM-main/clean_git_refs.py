
import os
import sys

def clean_git_refs():
    git_dir = ".git"
    if not os.path.exists(git_dir):
        print("Not a git repository")
        return

    # Delete loose ref file if it exists
    loose_ref = os.path.join(git_dir, "refs", "remotes", "origin", "main")
    if os.path.exists(loose_ref):
        try:
            os.remove(loose_ref)
            print(f"Removed loose ref: {loose_ref}")
        except Exception as e:
            print(f"Failed to remove {loose_ref}: {e}")
    else:
        print(f"Loose ref not found: {loose_ref}")

    # Delete log file if it exists
    log_file = os.path.join(git_dir, "logs", "refs", "remotes", "origin", "main")
    if os.path.exists(log_file):
        try:
            os.remove(log_file)
            print(f"Removed log file: {log_file}")
        except Exception as e:
            print(f"Failed to remove {log_file}: {e}")

    # Clean packed-refs
    packed_refs_path = os.path.join(git_dir, "packed-refs")
    if os.path.exists(packed_refs_path):
        print(f"Checking packed-refs at {packed_refs_path}")
        try:
            with open(packed_refs_path, 'r') as f:
                lines = f.readlines()
            
            new_lines = []
            removed_count = 0
            for line in lines:
                if "refs/remotes/origin/main" in line:
                    removed_count += 1
                    continue
                new_lines.append(line)
            
            if removed_count > 0:
                with open(packed_refs_path, 'w') as f:
                    f.writelines(new_lines)
                print(f"Removed {removed_count} lines from packed-refs")
            else:
                print("No matching lines found in packed-refs")
        except Exception as e:
            print(f"Error processing packed-refs: {e}")
    else:
        print("packed-refs file not found")

if __name__ == "__main__":
    clean_git_refs()

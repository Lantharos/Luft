rover-create = Create
rover-original-changed = The original changed while it was being copied, so both copies were kept.
rover-apply-mode = Apply
rover-archive-zip = ZIP
rover-archive-tar = Tar + Zstandard
rover-search-more = First { $count } results
rover-paste-into = Paste into folder
rover-filter-folder = Filter folder
rover-history-changed = The item changed or moved. It was left untouched.
rover-history-incomplete = Some names couldn’t be restored. Show hidden files to find items starting with .rover-rename-.
rover-project-changed = The project changed. Reopen Version Control to check this folder.
rover-project-busy = A Git command is still running. Try again when it finishes.
rover-project-all = Select all changes
rover-project-no-diff = No text preview for this change
rover-project-limited = Showing the first 512 KiB
rover-project-conflicts = Resolve the conflicts before committing.
rover-project-merge = Select all changes to finish the merge or cherry-pick.
rover-project-commit-count = { $count ->
    [one] Commit { $count } file
   *[other] Commit { $count } files
}
rover-project-sync-title = Sync “{ $project }”?
rover-project-sync-description = Git may pull changes from the remote or push your local commits to it.

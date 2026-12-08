-- Add sort_order to projects for custom move up/down ordering
ALTER TABLE projects ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;

UPDATE projects
SET sort_order = (
    SELECT COUNT(*)
    FROM projects p2
    WHERE p2.user_id = projects.user_id
      AND p2.name <= projects.name
);

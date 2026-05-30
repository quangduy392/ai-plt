"""Initial schema

Revision ID: 001
Revises:
Create Date: 2026-05-01 00:00:00.000000
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = '001'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Extensions
    op.execute('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"')
    op.execute('CREATE EXTENSION IF NOT EXISTS "pg_trgm"')

    # organizations
    op.create_table('organizations',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('slug', sa.String(100), nullable=False, unique=True),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('plan', sa.String(20), nullable=False, server_default='free'),
        sa.Column('gpu_quota_hours', sa.Integer(), nullable=False, server_default='100'),
        sa.Column('storage_quota_gb', sa.Integer(), nullable=False, server_default='100'),
        sa.Column('status', sa.String(20), nullable=False, server_default='active'),
        sa.Column('settings', postgresql.JSONB(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # workspaces
    op.create_table('workspaces',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('org_id', sa.String(36), sa.ForeignKey('organizations.id', ondelete='CASCADE'), nullable=False),
        sa.Column('slug', sa.String(100), nullable=False),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint('org_id', 'slug', name='uq_workspace_org_slug'),
    )
    op.create_index('ix_workspaces_org_id', 'workspaces', ['org_id'])

    # users
    op.create_table('users',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('email', sa.String(255), nullable=False, unique=True),
        sa.Column('hashed_password', sa.String(255), nullable=True),
        sa.Column('full_name', sa.String(255), nullable=False),
        sa.Column('avatar_url', sa.String(512), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default='true'),
        sa.Column('is_platform_admin', sa.Boolean(), nullable=False, server_default='false'),
        sa.Column('keycloak_id', sa.String(36), nullable=True, unique=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_users_email', 'users', ['email'])

    # org_memberships
    op.create_table('org_memberships',
        sa.Column('user_id', sa.String(36), sa.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('org_id', sa.String(36), sa.ForeignKey('organizations.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('role', sa.String(20), nullable=False, server_default='member'),
        sa.Column('joined_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_org_memberships_org_id', 'org_memberships', ['org_id'])

    # workspace_memberships
    op.create_table('workspace_memberships',
        sa.Column('user_id', sa.String(36), sa.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('ws_id', sa.String(36), sa.ForeignKey('workspaces.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('role', sa.String(20), nullable=False, server_default='developer'),
        sa.Column('joined_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ai_models
    op.create_table('ai_models',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('display_name', sa.String(255), nullable=False),
        sa.Column('version', sa.String(50), nullable=False, server_default='1.0.0'),
        sa.Column('type', sa.String(20), nullable=False),
        sa.Column('architecture', sa.String(100), nullable=False),
        sa.Column('parameter_count', sa.BigInteger(), nullable=True),
        sa.Column('context_length', sa.Integer(), nullable=True),
        sa.Column('languages', postgresql.ARRAY(sa.String()), nullable=True),
        sa.Column('license', sa.String(100), nullable=True),
        sa.Column('source', sa.String(50), nullable=False, server_default='platform'),
        sa.Column('source_id', sa.String(255), nullable=True),
        sa.Column('hardware_requirements', postgresql.JSONB(), nullable=True),
        sa.Column('benchmarks', postgresql.JSONB(), nullable=True),
        sa.Column('tags', postgresql.ARRAY(sa.String()), nullable=True),
        sa.Column('org_id', sa.String(36), sa.ForeignKey('organizations.id', ondelete='CASCADE'), nullable=True),
        sa.Column('storage_path', sa.String(512), nullable=True),
        sa.Column('status', sa.String(20), nullable=False, server_default='ready'),
        sa.Column('created_by', sa.String(36), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_ai_models_org_id', 'ai_models', ['org_id'])
    op.create_index('ix_ai_models_type', 'ai_models', ['type'])

    # inference_endpoints
    op.create_table('inference_endpoints',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('model_id', sa.String(36), sa.ForeignKey('ai_models.id', ondelete='CASCADE'), nullable=False),
        sa.Column('org_id', sa.String(36), sa.ForeignKey('organizations.id', ondelete='CASCADE'), nullable=False),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('mode', sa.String(20), nullable=False, server_default='shared'),
        sa.Column('status', sa.String(20), nullable=False, server_default='pending'),
        sa.Column('url', sa.String(512), nullable=True),
        sa.Column('gpu_type', sa.String(50), nullable=True),
        sa.Column('gpu_count', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('replicas', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('config', postgresql.JSONB(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_inference_endpoints_org_id', 'inference_endpoints', ['org_id'])

    # datasets
    op.create_table('datasets',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('org_id', sa.String(36), sa.ForeignKey('organizations.id', ondelete='CASCADE'), nullable=False),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('format', sa.String(20), nullable=False, server_default='jsonl'),
        sa.Column('size_bytes', sa.BigInteger(), nullable=True),
        sa.Column('row_count', sa.Integer(), nullable=True),
        sa.Column('validation_errors', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('status', sa.String(20), nullable=False, server_default='uploading'),
        sa.Column('storage_path', sa.String(512), nullable=True),
        sa.Column('created_by', sa.String(36), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_datasets_org_id', 'datasets', ['org_id'])

    # fine_tuning_jobs
    op.create_table('fine_tuning_jobs',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('org_id', sa.String(36), sa.ForeignKey('organizations.id', ondelete='CASCADE'), nullable=False),
        sa.Column('base_model_id', sa.String(36), sa.ForeignKey('ai_models.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('output_model_id', sa.String(36), sa.ForeignKey('ai_models.id', ondelete='SET NULL'), nullable=True),
        sa.Column('output_model_name', sa.String(255), nullable=False),
        sa.Column('dataset_id', sa.String(36), sa.ForeignKey('datasets.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('config', postgresql.JSONB(), nullable=False),
        sa.Column('status', sa.String(20), nullable=False, server_default='queued'),
        sa.Column('progress', postgresql.JSONB(), nullable=True),
        sa.Column('error_message', sa.Text(), nullable=True),
        sa.Column('k8s_job_name', sa.String(255), nullable=True),
        sa.Column('created_by', sa.String(36), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('started_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_fine_tuning_jobs_org_id', 'fine_tuning_jobs', ['org_id'])

    # knowledge_bases
    op.create_table('knowledge_bases',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('ws_id', sa.String(36), sa.ForeignKey('workspaces.id', ondelete='CASCADE'), nullable=False),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('embedding_model_id', sa.String(36), sa.ForeignKey('ai_models.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('chunk_size', sa.Integer(), nullable=False, server_default='512'),
        sa.Column('chunk_overlap', sa.Integer(), nullable=False, server_default='64'),
        sa.Column('chunker_type', sa.String(20), nullable=False, server_default='recursive'),
        sa.Column('status', sa.String(20), nullable=False, server_default='idle'),
        sa.Column('document_count', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_knowledge_bases_ws_id', 'knowledge_bases', ['ws_id'])

    # documents
    op.create_table('documents',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('kb_id', sa.String(36), sa.ForeignKey('knowledge_bases.id', ondelete='CASCADE'), nullable=False),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('source_type', sa.String(30), nullable=False, server_default='upload'),
        sa.Column('source_url', sa.String(2048), nullable=True),
        sa.Column('mime_type', sa.String(100), nullable=True),
        sa.Column('size_bytes', sa.BigInteger(), nullable=True),
        sa.Column('storage_path', sa.String(512), nullable=True),
        sa.Column('status', sa.String(20), nullable=False, server_default='pending'),
        sa.Column('chunk_count', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('error_message', sa.Text(), nullable=True),
        sa.Column('indexed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_documents_kb_id', 'documents', ['kb_id'])

    # apps
    op.create_table('apps',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('ws_id', sa.String(36), sa.ForeignKey('workspaces.id', ondelete='CASCADE'), nullable=False),
        sa.Column('type', sa.String(20), nullable=False, server_default='rag'),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('flow_state', postgresql.JSONB(), nullable=True),
        sa.Column('version', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('status', sa.String(20), nullable=False, server_default='draft'),
        sa.Column('published_url', sa.String(512), nullable=True),
        sa.Column('created_by', sa.String(36), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_apps_ws_id', 'apps', ['ws_id'])

    # app_versions
    op.create_table('app_versions',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('app_id', sa.String(36), sa.ForeignKey('apps.id', ondelete='CASCADE'), nullable=False),
        sa.Column('version', sa.Integer(), nullable=False),
        sa.Column('flow_state', postgresql.JSONB(), nullable=True),
        sa.Column('changelog', sa.Text(), nullable=True),
        sa.Column('published_by', sa.String(36), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # conversations
    op.create_table('conversations',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('app_id', sa.String(36), sa.ForeignKey('apps.id', ondelete='CASCADE'), nullable=False),
        sa.Column('org_id', sa.String(36), sa.ForeignKey('organizations.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', sa.String(36), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('title', sa.String(255), nullable=True),
        sa.Column('model_id', sa.String(36), nullable=True),
        sa.Column('parameters', postgresql.JSONB(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_conversations_app_id', 'conversations', ['app_id'])

    # messages
    op.create_table('messages',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('conv_id', sa.String(36), sa.ForeignKey('conversations.id', ondelete='CASCADE'), nullable=False),
        sa.Column('role', sa.String(20), nullable=False),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column('tool_calls', postgresql.JSONB(), nullable=True),
        sa.Column('token_count', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_messages_conv_id', 'messages', ['conv_id'])

    # api_keys
    op.create_table('api_keys',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('user_id', sa.String(36), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('org_id', sa.String(36), sa.ForeignKey('organizations.id', ondelete='CASCADE'), nullable=False),
        sa.Column('key_hash', sa.String(64), nullable=False, unique=True),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('prefix', sa.String(20), nullable=False),
        sa.Column('scopes', postgresql.ARRAY(sa.String()), nullable=True),
        sa.Column('last_used_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_api_keys_key_hash', 'api_keys', ['key_hash'])
    op.create_index('ix_api_keys_user_id', 'api_keys', ['user_id'])

    # usage_records
    op.create_table('usage_records',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('org_id', sa.String(36), sa.ForeignKey('organizations.id', ondelete='CASCADE'), nullable=False),
        sa.Column('resource_type', sa.String(50), nullable=False),
        sa.Column('quantity', sa.Numeric(precision=18, scale=4), nullable=False),
        sa.Column('unit', sa.String(30), nullable=False),
        sa.Column('metadata', postgresql.JSONB(), nullable=True),
        sa.Column('recorded_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_usage_records_org_id', 'usage_records', ['org_id'])
    op.create_index('ix_usage_records_recorded_at', 'usage_records', ['recorded_at'])

    # audit_logs
    op.create_table('audit_logs',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('event_type', sa.String(100), nullable=False),
        sa.Column('actor_user_id', sa.String(36), nullable=True),
        sa.Column('actor_email', sa.String(255), nullable=True),
        sa.Column('actor_ip', sa.String(45), nullable=True),
        sa.Column('resource_type', sa.String(50), nullable=True),
        sa.Column('resource_id', sa.String(36), nullable=True),
        sa.Column('resource_name', sa.String(255), nullable=True),
        sa.Column('org_id', sa.String(36), nullable=True),
        sa.Column('ws_id', sa.String(36), nullable=True),
        sa.Column('result', sa.String(20), nullable=False, server_default='success'),
        sa.Column('metadata', postgresql.JSONB(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index('ix_audit_logs_org_id', 'audit_logs', ['org_id'])
    op.create_index('ix_audit_logs_event_type', 'audit_logs', ['event_type'])
    op.create_index('ix_audit_logs_created_at', 'audit_logs', ['created_at'])

    # Seed default platform models
    op.execute("""
    INSERT INTO ai_models (id, name, display_name, version, type, architecture, parameter_count, context_length, languages, license, source, source_id, hardware_requirements, benchmarks, tags, org_id, status)
    VALUES
        ('model-phogpt-75b', 'PhoGPT-7.5B-Instruct', 'PhoGPT 7.5B Instruct', '1.0.0', 'llm', 'gpt', 7500000000, 4096, ARRAY['vi'], 'apache-2.0', 'huggingface', 'VinAI/PhoGPT-7.5B-Instruct', '{"min_vram_gb": 16, "recommended_vram_gb": 24, "min_ram_gb": 32}'::jsonb, '{"throughput_tokens_per_sec": 350}'::jsonb, ARRAY['chat', 'instruction', 'vietnamese'], NULL, 'ready'),
        ('model-llama31-8b', 'Llama-3.1-8B-Instruct', 'Llama 3.1 8B Instruct', '1.0.0', 'llm', 'llama', 8000000000, 128000, ARRAY['vi', 'en', 'fr', 'de', 'es', 'it', 'pt', 'hi', 'th', 'zh'], 'llama3.1', 'huggingface', 'meta-llama/Meta-Llama-3.1-8B-Instruct', '{"min_vram_gb": 16, "recommended_vram_gb": 24, "min_ram_gb": 32}'::jsonb, '{"throughput_tokens_per_sec": 450}'::jsonb, ARRAY['chat', 'instruction', 'multilingual'], NULL, 'ready'),
        ('model-llama31-70b', 'Llama-3.1-70B-Instruct', 'Llama 3.1 70B Instruct', '1.0.0', 'llm', 'llama', 70000000000, 128000, ARRAY['vi', 'en', 'fr', 'de', 'es', 'it', 'pt', 'hi', 'th', 'zh'], 'llama3.1', 'huggingface', 'meta-llama/Meta-Llama-3.1-70B-Instruct', '{"min_vram_gb": 140, "recommended_vram_gb": 160, "min_ram_gb": 256}'::jsonb, '{"throughput_tokens_per_sec": 80}'::jsonb, ARRAY['chat', 'instruction', 'multilingual'], NULL, 'ready'),
        ('model-mistral-7b', 'Mistral-7B-Instruct-v0.3', 'Mistral 7B Instruct v0.3', '1.0.0', 'llm', 'mistral', 7000000000, 32768, ARRAY['en', 'fr', 'de', 'es', 'it', 'pt', 'nl', 'ru'], 'apache-2.0', 'huggingface', 'mistralai/Mistral-7B-Instruct-v0.3', '{"min_vram_gb": 14, "recommended_vram_gb": 16, "min_ram_gb": 32}'::jsonb, '{"throughput_tokens_per_sec": 500}'::jsonb, ARRAY['chat', 'instruction'], NULL, 'ready'),
        ('model-qwen25-14b', 'Qwen2.5-14B-Instruct', 'Qwen 2.5 14B Instruct', '1.0.0', 'llm', 'qwen', 14000000000, 131072, ARRAY['zh', 'en', 'vi'], 'qwen', 'huggingface', 'Qwen/Qwen2.5-14B-Instruct', '{"min_vram_gb": 28, "recommended_vram_gb": 40, "min_ram_gb": 64}'::jsonb, '{"throughput_tokens_per_sec": 250}'::jsonb, ARRAY['chat', 'instruction', 'multilingual'], NULL, 'ready'),
        ('model-bge-m3', 'BGE-M3', 'BGE-M3 Embedding', '1.0.0', 'embedding', 'bert', 570000000, 8192, ARRAY['vi', 'en', 'zh', 'fr', 'de', 'es', 'it', 'pt', 'ja', 'ko'], 'mit', 'huggingface', 'BAAI/bge-m3', '{"min_vram_gb": 2, "recommended_vram_gb": 4, "min_ram_gb": 8}'::jsonb, '{"ndcg_at_10": 0.739}'::jsonb, ARRAY['embedding', 'multilingual', 'hybrid'], NULL, 'ready'),
        ('model-e5-large', 'multilingual-e5-large', 'Multilingual E5 Large', '1.0.0', 'embedding', 'bert', 560000000, 512, ARRAY['vi', 'en', 'zh', 'fr', 'de', 'es', 'it', 'pt', 'ja', 'ko', 'ar', 'ru'], 'mit', 'huggingface', 'intfloat/multilingual-e5-large', '{"min_vram_gb": 2, "recommended_vram_gb": 4, "min_ram_gb": 8}'::jsonb, '{"ndcg_at_10": 0.712}'::jsonb, ARRAY['embedding', 'multilingual'], NULL, 'ready'),
        ('model-bge-reranker', 'BGE-Reranker-v2-m3', 'BGE Reranker v2 M3', '1.0.0', 'reranker', 'bert', 568000000, 512, ARRAY['vi', 'en', 'zh'], 'mit', 'huggingface', 'BAAI/bge-reranker-v2-m3', '{"min_vram_gb": 2, "recommended_vram_gb": 4, "min_ram_gb": 8}'::jsonb, '{}'::jsonb, ARRAY['reranker', 'multilingual'], NULL, 'ready'),
        ('model-llava-7b', 'LLaVA-1.6-Mistral-7B', 'LLaVA 1.6 Mistral 7B', '1.0.0', 'vision', 'llava', 7000000000, 4096, ARRAY['en'], 'apache-2.0', 'huggingface', 'llava-hf/llava-v1.6-mistral-7b-hf', '{"min_vram_gb": 16, "recommended_vram_gb": 24, "min_ram_gb": 32}'::jsonb, '{}'::jsonb, ARRAY['vision', 'multimodal'], NULL, 'ready'),
        ('model-whisper-large', 'Whisper-large-v3', 'Whisper Large v3', '1.0.0', 'speech', 'whisper', 1550000000, 0, ARRAY['vi', 'en', 'zh', 'fr', 'de', 'ja', 'ko', 'es', 'it', 'pt'], 'mit', 'huggingface', 'openai/whisper-large-v3', '{"min_vram_gb": 4, "recommended_vram_gb": 8, "min_ram_gb": 16}'::jsonb, '{}'::jsonb, ARRAY['speech', 'asr', 'multilingual'], NULL, 'ready')
    ON CONFLICT (id) DO NOTHING;
    """)


def downgrade() -> None:
    op.drop_table('audit_logs')
    op.drop_table('usage_records')
    op.drop_table('api_keys')
    op.drop_table('messages')
    op.drop_table('conversations')
    op.drop_table('app_versions')
    op.drop_table('apps')
    op.drop_table('documents')
    op.drop_table('knowledge_bases')
    op.drop_table('fine_tuning_jobs')
    op.drop_table('datasets')
    op.drop_table('inference_endpoints')
    op.drop_table('ai_models')
    op.drop_table('workspace_memberships')
    op.drop_table('org_memberships')
    op.drop_table('users')
    op.drop_table('workspaces')
    op.drop_table('organizations')

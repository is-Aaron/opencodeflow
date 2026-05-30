#!/bin/bash

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# 项目信息
PROJECT_NAME="OpenCodeflow"
BACKEND_PORT=8934
FRONTEND_PORT=8173

# 强制设置环境变量，避免被旧的环境变量覆盖
export PORT=$BACKEND_PORT
export VITE_PORT=$FRONTEND_PORT

# 打印带颜色的消息
print_info() {
    echo -e "${BLUE}ℹ${NC} $1"
}

print_success() {
    echo -e "${GREEN}✓${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

print_header() {
    echo -e "${PURPLE}================================${NC}"
    echo -e "${PURPLE}  $1${NC}"
    echo -e "${PURPLE}================================${NC}"
}

# 检查命令是否存在
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# 检查 Node.js
check_node() {
    print_info "检查 Node.js..."
    if ! command_exists node; then
        print_error "未找到 Node.js，请先安装 Node.js (>= 18.0.0)"
        exit 1
    fi

    NODE_VERSION=$(node -v | cut -d'v' -f2)
    print_success "Node.js 版本: v$NODE_VERSION"
}

# 检查 pnpm
check_pnpm() {
    print_info "检查 pnpm..."
    if ! command_exists pnpm; then
        print_error "未找到 pnpm，请先安装 pnpm (corepack enable 或 npm install -g pnpm)"
        exit 1
    fi

    PNPM_VERSION=$(pnpm -v)
    print_success "pnpm 版本: $PNPM_VERSION"
}

# 检查依赖是否已安装
check_dependencies() {
    print_info "检查项目依赖..."

    if [ ! -d "node_modules" ]; then
        print_warning "未找到 node_modules 目录"
        print_info "正在安装依赖..."
        pnpm install
        if [ $? -ne 0 ]; then
            print_error "依赖安装失败"
            exit 1
        fi
        print_success "依赖安装完成"
    else
        print_success "依赖已安装"
    fi
}

# 检查端口是否被占用
check_port() {
    local port=$1
    if lsof -Pi :$port -sTCP:LISTEN -t >/dev/null 2>&1; then
        return 0
    else
        return 1
    fi
}

# 杀死占用端口的进程
kill_port() {
    local port=$1
    local pids=$(lsof -ti:$port 2>/dev/null)

    if [ -z "$pids" ]; then
        return 0
    fi

    print_warning "端口 $port 被占用，正在清理..."
    echo "$pids" | while read pid; do
        if [ -n "$pid" ]; then
            print_info "杀死进程 PID: $pid"
            kill -9 $pid 2>/dev/null
            if [ $? -eq 0 ]; then
                print_success "进程 $pid 已终止"
            else
                print_error "无法终止进程 $pid"
            fi
        fi
    done

    # 等待端口释放
    sleep 1

    # 验证端口是否已释放
    if check_port $port; then
        print_error "端口 $port 仍然被占用"
        return 1
    else
        print_success "端口 $port 已释放"
        return 0
    fi
}

# 清理所有项目端口
cleanup_ports() {
    print_header "清理端口占用"

    local ports_cleaned=0

    # 检查并清理后端端口
    if check_port $BACKEND_PORT; then
        kill_port $BACKEND_PORT
        ports_cleaned=$((ports_cleaned + 1))
    else
        print_info "后端端口 $BACKEND_PORT 未被占用"
    fi

    # 检查并清理前端端口
    if check_port $FRONTEND_PORT; then
        kill_port $FRONTEND_PORT
        ports_cleaned=$((ports_cleaned + 1))
    else
        print_info "前端端口 $FRONTEND_PORT 未被占用"
    fi

    if [ $ports_cleaned -eq 0 ]; then
        print_success "所有端口都空闲"
    else
        print_success "已清理 $ports_cleaned 个端口"
    fi

    echo ""
}

# 显示菜单
show_menu() {
    echo ""
    print_header "$PROJECT_NAME - 启动菜单"
    echo ""
    echo "  ${CYAN}1)${NC} 启动前端和后端 (推荐)"
    echo "  ${CYAN}2)${NC} 仅启动后端"
    echo "  ${CYAN}3)${NC} 仅启动前端"
    echo "  ${CYAN}4)${NC} 安装依赖"
    echo "  ${CYAN}5)${NC} 构建项目"
    echo "  ${CYAN}6)${NC} 类型检查"
    echo "  ${CYAN}7)${NC} 清理端口占用"
    echo "  ${CYAN}0)${NC} 退出"
    echo ""
}

# 启动前端和后端
start_all() {
    print_header "启动前端和后端"

    # 自动清理占用的端口
    if check_port $BACKEND_PORT || check_port $FRONTEND_PORT; then
        cleanup_ports
    fi

    print_info "正在启动开发服务器..."
    print_info "前端: ${CYAN}http://localhost:$FRONTEND_PORT${NC}"
    print_info "后端: ${CYAN}http://localhost:$BACKEND_PORT${NC}"
    print_info "健康检查: ${CYAN}http://localhost:$BACKEND_PORT/health${NC}"
    echo ""
    print_warning "按 Ctrl+C 停止服务器"
    echo ""

    pnpm run dev
}

# 仅启动后端
start_backend() {
    print_header "启动后端服务器"

    # 自动清理占用的端口
    if check_port $BACKEND_PORT; then
        kill_port $BACKEND_PORT
    fi

    print_info "正在启动后端服务器..."
    print_info "后端: ${CYAN}http://localhost:$BACKEND_PORT${NC}"
    print_info "健康检查: ${CYAN}http://localhost:$BACKEND_PORT/health${NC}"
    echo ""
    print_warning "按 Ctrl+C 停止服务器"
    echo ""

    pnpm run dev:backend
}

# 仅启动前端
start_frontend() {
    print_header "启动前端开发服务器"

    # 自动清理占用的端口
    if check_port $FRONTEND_PORT; then
        kill_port $FRONTEND_PORT
    fi

    print_info "正在启动前端开发服务器..."
    print_info "前端: ${CYAN}http://localhost:$FRONTEND_PORT${NC}"
    print_info "提示: 请确保后端服务器已在 http://localhost:$BACKEND_PORT 运行"
    echo ""
    print_warning "按 Ctrl+C 停止服务器"
    echo ""

    pnpm run dev:frontend
}

# 安装依赖
install_deps() {
    print_header "安装项目依赖"
    print_info "正在安装依赖..."
    pnpm install
    if [ $? -eq 0 ]; then
        print_success "依赖安装完成"
    else
        print_error "依赖安装失败"
    fi
}

# 构建项目
build_project() {
    print_header "构建项目"
    print_info "正在构建..."
    pnpm run build
    if [ $? -eq 0 ]; then
        print_success "构建完成"
    else
        print_error "构建失败"
    fi
}

# 类型检查
type_check() {
    print_header "TypeScript 类型检查"
    print_info "正在进行类型检查..."
    pnpm run type-check
    if [ $? -eq 0 ]; then
        print_success "类型检查通过"
    else
        print_error "类型检查失败"
    fi
}

# 主函数
main() {
    clear
    print_header "欢迎使用 $PROJECT_NAME"

    # 环境检查
    check_node
    check_pnpm
    check_dependencies

    # 如果有命令行参数，直接执行
    if [ $# -gt 0 ]; then
        case "$1" in
            "all"|"dev")
                start_all
                ;;
            "backend"|"be")
                start_backend
                ;;
            "frontend"|"fe")
                start_frontend
                ;;
            "cleanup"|"clean")
                cleanup_ports
                ;;
            "install"|"i")
                install_deps
                ;;
            "build"|"b")
                build_project
                ;;
            "check"|"c")
                type_check
                ;;
            "menu"|"m")
                # 显示菜单
                ;;
            *)
        print_error "未知命令: $1"
        echo "可用命令: all, backend, frontend, cleanup, install, build, check, menu"
                exit 1
                ;;
        esac

        # 如果是 menu 参数，继续显示菜单，否则退出
        if [ "$1" != "menu" ] && [ "$1" != "m" ]; then
            exit 0
        fi
    else
        # 没有参数，默认启动前端和后端
        print_info "未指定参数，默认启动前端和后端"
        print_info "提示: 使用 './scripts/start.sh menu' 打开交互式菜单"
        echo ""
        start_all
        exit 0
    fi

    # 显示菜单循环
    while true; do
        show_menu
        read -p "$(echo -e ${CYAN}请选择一个选项 [0-6]:${NC} )" choice

        case $choice in
            1)
                start_all
                break
                ;;
            2)
                start_backend
                break
                ;;
            3)
                start_frontend
                break
                ;;
            4)
                install_deps
                ;;
            5)
                build_project
                ;;
            6)
                type_check
                ;;
            7)
                cleanup_ports
                ;;
            0)
                print_info "再见！"
                exit 0
                ;;
            *)
                print_error "无效的选项，请重新选择"
                sleep 1
                clear
                print_header "欢迎使用 $PROJECT_NAME"
                ;;
        esac

        # 如果不是启动选项，显示继续提示
        if [[ $choice != "1" && $choice != "2" && $choice != "3" ]]; then
            echo ""
            read -p "$(echo -e ${CYAN}按 Enter 继续...${NC})"
            clear
            print_header "欢迎使用 $PROJECT_NAME"
        fi
    done
}

# 捕获 Ctrl+C
trap 'echo -e "\n"; print_warning "已停止"; exit 0' INT

# 运行主函数
main "$@"
